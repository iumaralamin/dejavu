// src/config/server.js
// Optional: set your backend endpoint that can delete Cloudinary assets.
// This endpoint should be a server you control that uses your Cloudinary API key/secret
// to call the Cloudinary Admin API to delete resources by public_id.
// Example server API: POST /cloudinary/delete { publicIds: ['folder/cover_123', 'folder/book_123'] }

export const CLOUDINARY_DELETE_ENDPOINT = ''; // e.g. 'https://your-server.example.com/api/cloudinary/delete'
