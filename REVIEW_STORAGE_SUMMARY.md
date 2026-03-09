# Book Reviews Storage System - Complete Documentation

## Overview
Reviews in the DejaVu app are stored in a Firestore **top-level collection** named `reviews` and are created/managed through the Firebase Firestore database.

---

## 1. Collection Structure

### Collection: `reviews`
**Path in Firestore:** `reviews/`

**Collection defined in:** [src/firebase/firestore.js](src/firebase/firestore.js#L1-L35)

```javascript
// Collections
export const collections = {
    USERS: 'users',
    BOOKS: 'books',
    DOWNLOADS: 'downloads',
    REVIEWS: 'reviews',        // ← Review collection here
    BOOKMARKS: 'bookmarks',
    NOTIFICATIONS: 'notifications',
};
```

---

## 2. Review Document Fields

When a review is saved to Firestore, it contains the following fields:

| Field | Type | Description | Example |
|-------|------|-------------|---------|
| `id` | string | Auto-generated document ID | `"abc123xyz"` |
| `bookId` | string | ID of the reviewed book | `"book_123"` |
| `userId` | string | ID of the reviewer (user who wrote the review) | `"user_456"` |
| `text` | string | The review content/text | `"Great book, highly recommended!"` |
| `rating` | number | Star rating (typically 1-5) | `4` or `5` |
| `createdAt` | timestamp | When the review was created | `Timestamp(1704710400)` |
| `displayName` | string | Reviewer's display name (added via enrichment) | `"John Doe"` |
| `userAvatar` | string | Reviewer's profile photo URL (added via enrichment) | `"https://..."` |

---

## 3. How Reviews Are Saved

### Function: `addReview()`
**File:** [src/firebase/firestore.js](src/firebase/firestore.js#L724-L771)

**Function Signature:**
```javascript
export const addReview = async (bookId, userId, text, rating = 5)
```

**Parameters:**
- `bookId` (string, required): The ID of the book being reviewed
- `userId` (string, required): The ID of the user writing the review
- `text` (string, required): The review text content
- `rating` (number, optional): Star rating, defaults to 5

**Code Implementation:**
```javascript
export const addReview = async (bookId, userId, text, rating = 5) => {
    try {
        const reviewsRef = collection(db, collections.REVIEWS);
        const newRef = doc(reviewsRef);
        await setDoc(newRef, {
            bookId: bookId || '',
            userId: userId || '',
            text: text || '',
            rating: rating || 5,
            createdAt: serverTimestamp(),
        });

        await updateBookStats(bookId, 'reviewCount');
        
        // Create an in-app notification for the book uploader (if different from reviewer)
        try {
            const book = await getBook(bookId);
            console.log('[addReview] book.uploaderId:', book?.uploaderId, 'userId:', userId, 'match:', book?.uploaderId === userId);
            if (book && book.uploaderId && userId && book.uploaderId !== userId) {
                // Fetch reviewer name to include in notification title
                let reviewerName = 'Someone';
                try {
                    const reviewerRef = doc(db, collections.USERS, userId);
                    const reviewerSnap = await getDoc(reviewerRef);
                    console.log('[addReview] reviewer snap exists:', reviewerSnap.exists());
                    if (reviewerSnap.exists()) {
                        const reviewerData = reviewerSnap.data();
                        reviewerName = reviewerData.displayName || reviewerData.name || reviewerData.email || 'Someone';
                        console.log('[addReview] reviewerName:', reviewerName);
                    }
                } catch (e) {
                    console.error('Failed to fetch reviewer name for notification', e);
                }
                const title = `New review from ${reviewerName}`;
                const body = (text || '').length > 140 ? (text || '').slice(0, 140) + '…' : (text || '');
                console.log('[addReview] creating notification with title:', title);
                await addNotification({
                    toUserId: book.uploaderId,
                    fromUserId: userId,
                    bookId,
                    reviewId: newRef.id,
                    title,
                    body,
                    type: 'review',
                });
            }
        } catch (e) {
            console.error('addReview notification error', e);
        }
        return { success: true, reviewId: newRef.id };
    } catch (error) {
        console.error('addReview error', error);
        return { success: false, error };
    }
};
```

**What Happens:**
1. Creates a new document in the `reviews` collection
2. Saves review data with timestamp
3. Updates the book's `reviewCount` field
4. Sends a notification to the book uploader (if they're not the reviewer)

**Returns:** `{ success: true, reviewId: newRef.id }`

---

## 4. Where Reviews Are Created

### File: [src/screens/main/BookDetailScreen.js](src/screens/main/BookDetailScreen.js#L507-L543)

**Function:** `handleAddReview()`

**Code Snippet:**
```javascript
const handleAddReview = async () => {
    const user = getCurrentUser();
    if (!user) {
        Alert.alert('Login Required', 'Please login to review books');
        return;
    }
    if (!reviewText || !reviewText.trim()) return;

    // Check if user already has a review with same text (anti-spam)
    const trimmedText = reviewText.trim();
    const isDuplicate = reviews.some(r => r.userId === user.uid && r.text === trimmedText);
    if (isDuplicate) {
        Alert.alert('Duplicate Review', 'You already have a review with this text. Please write something different or edit your existing review.');
        return;
    }

    setIsSubmittingReview(true);
    try {
        await addReview(bookId || (book && book.id), user.uid, trimmedText, rating);
        setReviewText('');
        setRating(5);
        // Send notification to reviewer
        try {
            await initDeviceNotifications();
            await showProgressNotification(`review_${Date.now()}`, '✓ Review Posted', 'Your review has been published!');
        } catch (e) {
            console.warn('Failed to send review notification', e);
        }
    } catch (err) {
        Alert.alert('Error', 'Failed to post review');
    } finally {
        setIsSubmittingReview(false);
    }
};
```

**Related State Variables (BookDetailScreen):**
```javascript
const [reviews, setReviews] = useState([]);
const [reviewText, setReviewText] = useState('');
const [rating, setRating] = useState(5);
const [isSubmittingReview, setIsSubmittingReview] = useState(false);
const [editingReview, setEditingReview] = useState(null);
const [editReviewText, setEditReviewText] = useState('');
const [editRating, setEditRating] = useState(5);
```

---

## 5. How Reviews Are Fetched

### Function: `subscribeReviews()`
**File:** [src/firebase/firestore.js](src/firebase/firestore.js#L776-L845)

**Function Signature:**
```javascript
export const subscribeReviews = (bookId, callback)
```

**Features:**
- Real-time subscription using Firestore `onSnapshot()`
- Enriches reviews with user profile data (displayName, userAvatar)
- Sorts reviews by creation date
- Has fallback mechanism if real-time subscription fails

**Code:**
```javascript
export const subscribeReviews = (bookId, callback) => {
    try {
        const q = query(
            collection(db, collections.REVIEWS),
            where('bookId', '==', bookId)
        );

        const sortByCreated = (arr) => {
            const getTime = (t) => {
                if (!t) return 0;
                if (typeof t.toMillis === 'function') return t.toMillis();
                if (t.seconds) return t.seconds * 1000;
                return 0;
            };
            return arr.sort((a, b) => getTime(a.createdAt) - getTime(b.createdAt));
        };

        const enrichReviewsWithUserData = async (reviewDocs) => {
            const enriched = await Promise.all(
                reviewDocs.map(async (review) => {
                    if (review.userId) {
                        try {
                            const userRef = doc(db, collections.USERS, review.userId);
                            const userSnap = await getDoc(userRef);
                            if (userSnap.exists()) {
                                const userData = userSnap.data();
                                return {
                                    ...review,
                                    displayName: userData.displayName || userData.name || userData.fullName || userData.email || 'User',
                                    userAvatar: userData.profilePhoto || userData.photoURL || userData.avatar || null,
                                };
                            }
                        } catch (e) {
                            console.error('Error fetching user data for review:', e);
                        }
                    }
                    return review;
                })
            );
            return enriched;
        };

        const unsub = onSnapshot(q, async (snap) => {
            let reviews = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            reviews = await enrichReviewsWithUserData(reviews);
            reviews = sortByCreated(reviews);
            callback(reviews);
        }, (e) => {
            console.error('subscribeReviews error', e);
            // fallback: fetch once and sort client-side
            (async () => {
                try {
                    const snap2 = await getDocs(q);
                    let reviews2 = snap2.docs.map(d => ({ id: d.id, ...d.data() }));
                    reviews2 = await enrichReviewsWithUserData(reviews2);
                    reviews2 = sortByCreated(reviews2);
                    callback(reviews2);
                } catch (e2) {
                    console.error('subscribeReviews fallback error', e2);
                }
            })();
        });

        return unsub;
    } catch (error) {
        console.error('subscribeReviews setup error', error);
        return () => { };
    }
};
```

**Usage in BookDetailScreen:**
```javascript
// Subscribe to reviews in real-time
useEffect(() => {
    let unsubReviews = null;
    if (bookId) {
        unsubReviews = subscribeReviews(bookId, (rs) => setReviews(rs));
    }
    return () => { if (unsubReviews) unsubReviews(); };
}, [bookId]);
```

---

## 6. How Reviews Are Deleted

### Function: `deleteReview()`
**File:** [src/firebase/firestore.js](src/firebase/firestore.js#L847-L892)

**Function Signature:**
```javascript
export const deleteReview = async (reviewId, requestingUserId)
```

**Parameters:**
- `reviewId` (string): The ID of the review to delete
- `requestingUserId` (string): The ID of the user requesting deletion (must be the review author)

**Features:**
- Authorization check: only the review author can delete
- Decrements the book's reviewCount
- Cleans up associated notifications

---

## 7. Related Collections

### `notifications` Collection
When a review is posted, a notification is created:

**File:** [src/firebase/firestore.js](src/firebase/firestore.js#L698-L721)

```javascript
export const addNotification = async ({ toUserId, fromUserId, bookId, reviewId, title = '', body = '', type = 'review' } = {}) => {
    try {
        const notifsRef = collection(db, collections.NOTIFICATIONS);
        const newRef = doc(notifsRef);
        await setDoc(newRef, {
            toUserId: toUserId || '',
            fromUserId: fromUserId || '',
            bookId: bookId || '',
            reviewId: reviewId || '',
            title: title || '',
            body: body || '',
            type: type || 'review',
            read: false,
            createdAt: serverTimestamp(),
        });
        console.log('addNotification created', newRef.id, 'to', toUserId);
        return { success: true, id: newRef.id };
    } catch (error) {
        console.error('addNotification error', error);
        return { success: false, error };
    }
};
```

---

## 8. Import Statements

To use these functions, import from firestore:

```javascript
import { 
    addReview, 
    deleteReview, 
    subscribeReviews 
} from '../../firebase/firestore';
```

---

## Summary

| Item | Details |
|------|---------|
| **Collection Name** | `reviews` |
| **Storage Location** | Top-level Firestore collection |
| **Main Create Function** | `addReview(bookId, userId, text, rating)` |
| **Main Delete Function** | `deleteReview(reviewId, requestingUserId)` |
| **Main Read Function** | `subscribeReviews(bookId, callback)` |
| **Primary UI Location** | [src/screens/main/BookDetailScreen.js](src/screens/main/BookDetailScreen.js) |
| **Firestore Configuration** | [src/firebase/firestore.js](src/firebase/firestore.js) |
| **Review Fields** | `bookId`, `userId`, `text`, `rating`, `createdAt` |
| **Key Features** | Real-time subscription, user data enrichment, anti-spam duplicate checking, auto-notifications |
