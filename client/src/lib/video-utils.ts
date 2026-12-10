/**
 * Gets a Cloudinary thumbnail for a video URL
 */
export const getThumbnailUrl = (url: string): string => {
    if (!url) return "";

    if (url.includes('cloudinary.com')) {
        const parts = url.split('/upload/');
        if (parts.length === 2) {
            const videoPath = parts[1].replace(/\.[^/.]+$/, "");
            return `${parts[0]}/upload/so_auto,f_jpg,q_auto,w_640/${videoPath}.jpg`;
        }
    }

    return url;
};

/**
 * Checks if a URL is a YouTube URL
 */
export const isYouTube = (url: string): boolean => {
    return url.includes('youtube.com') || url.includes('youtu.be');
};

/**
 * Gets YouTube embed URL
 */
export const getYouTubeEmbedUrl = (url: string): string => {
    if (!url) return "";
    if (url.includes("youtube.com/watch?v=")) {
        return url.replace("watch?v=", "embed/");
    }
    if (url.includes("youtu.be/")) {
        return url.replace("youtu.be/", "youtube.com/embed/");
    }
    return url;
};
