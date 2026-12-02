import { youTubeEmbedUrl, youTubeId, type VideoLink } from '../model';
import { Sheet } from './Sheet';

/**
 * Plays a YouTube link inside the app. The player is mounted only while the
 * sheet is open, so closing it stops the video.
 */
export function VideoSheet({ link, onClose }: { link: VideoLink | null; onClose: () => void }) {
  const id = link ? youTubeId(link.url) : null;
  return (
    <Sheet
      open={link !== null}
      onClose={onClose}
      title={link?.label || 'Video'}
      footer={
        link && (
          <a className="text-button" href={link.url} target="_blank" rel="noreferrer">
            Open in YouTube
          </a>
        )
      }
    >
      {id && (
        <div className="video-frame">
          <iframe
            src={youTubeEmbedUrl(id)}
            title={link?.label || 'Video'}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
      )}
    </Sheet>
  );
}
