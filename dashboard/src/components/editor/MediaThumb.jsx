import { isFilm } from '../../lib/film';

/** A small picture of a library file: the image, or a video's first frame. */
export default function MediaThumb({ src, className }) {
  return isFilm(src)
    ? <video src={`${src}#t=0.1`} muted playsInline preload="metadata" className={className} />
    : <img src={src} alt="" className={className} />;
}
