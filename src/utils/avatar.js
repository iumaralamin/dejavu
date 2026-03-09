import { Image } from 'react-native';

// Resolve the bundled default avatar to a URI so callers that use
// `source={{ uri: avatarFor(user) }}` keep working.
export const defaultAvatarUri = Image.resolveAssetSource(require('../../assets/images/default.png')).uri;

export const avatarFor = (obj) => {
    if (!obj) return defaultAvatarUri;
    // If caller passed a string URL already, return it
    if (typeof obj === 'string') return obj;

    return (
        obj.photoURL || obj.photoUrl || obj.profilePhoto || obj.profile_photo || obj.uploaderPhotoURL || obj.uploaderPhoto || obj.uploaderAvatar || obj.userAvatar || obj.avatar || defaultAvatarUri
    );
};

export default avatarFor;
