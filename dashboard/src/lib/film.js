/** Whether an address is a video file, which an <img> cannot show. */
export const isFilm = (url) => /\.(mp4|webm)([?#]|$)/i.test(url || '');
