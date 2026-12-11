import { useState } from "react";
import { Play } from "lucide-react";
import { usePlayback } from "@/hooks/queries";
import { assetUrl } from "@/lib/asset";
import { errorMessage, UnauthenticatedError } from "@/lib/errors";

const DEMO_VIDEO = "/videos/lecon-demo.mp4";

interface Props {
  lessonId: string;
  title: string;
  onEnded?: () => void;
}

/** Vidéo d'une leçon, selon son niveau (docs/API.md, `POST /lessons/{id}/playback`). */
export function LessonVideo({ lessonId, title, onEnded }: Props) {
  const playback = usePlayback(lessonId);

  if (playback.isPending) {
    return (
      <Frame>
        <p className="text-sm text-white/80" role="status">
          Chargement de la vidéo…
        </p>
      </Frame>
    );
  }
  if (playback.isError) {
    return (
      <Frame>
        <p className="max-w-md px-4 text-center text-sm text-white/90">
          {playback.error instanceof UnauthenticatedError
            ? `${errorMessage(playback.error)} Elle est réservée aux inscrits du cours.`
            : `Vidéo indisponible : ${errorMessage(playback.error)}`}
        </p>
      </Frame>
    );
  }
  if (playback.data.tier === "public") {
    return <YouTubeOnClick key={lessonId} youtubeId={playback.data.youtubeId} title={title} />;
  }
  const demo = playback.data.url === DEMO_VIDEO;
  return (
    <div className="bg-black">
      {/* Sous-titres : fournis pour la vidéo de démonstration ; ceux des vidéos déposées arrivent au jalon J4. */}
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <video
        key={lessonId}
        controls
        preload="metadata"
        poster={demo ? assetUrl("/videos/lecon-demo-poster.jpg") : undefined}
        className="mx-auto aspect-video max-h-[70vh] w-full"
        aria-label={`Vidéo : ${title}`}
        onEnded={onEnded}
      >
        <source src={assetUrl(playback.data.url)} type="video/mp4" />
        {demo && (
          <track
            kind="captions"
            src={assetUrl("/videos/lecon-demo.fr.vtt")}
            srcLang="fr"
            label="Français"
            default
          />
        )}
        Votre navigateur ne lit pas les vidéos HTML5.
      </video>
    </div>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-black">
      <div className="mx-auto flex aspect-video max-h-[70vh] w-full items-center justify-center">
        {children}
      </div>
    </div>
  );
}

/** Rien n'est chargé depuis YouTube avant le clic (pas de cookie, pas de requête vers Google). */
function YouTubeOnClick({ youtubeId, title }: { youtubeId: string; title: string }) {
  const [playing, setPlaying] = useState(false);
  if (playing) {
    return (
      <div className="bg-black">
        <iframe
          className="mx-auto aspect-video max-h-[70vh] w-full"
          src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(youtubeId)}?autoplay=1&rel=0`}
          title={`Vidéo : ${title}`}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      </div>
    );
  }
  return (
    <Frame>
      <button
        type="button"
        onClick={() => setPlaying(true)}
        className="flex flex-col items-center gap-3 rounded-xl p-6 text-white focus-ring"
      >
        <span
          className="flex h-16 w-16 items-center justify-center rounded-full bg-white/15"
          aria-hidden="true"
        >
          <Play className="h-8 w-8" />
        </span>
        <span className="font-medium">Lire la vidéo</span>
        <span className="text-xs text-white/70">Lecture sur YouTube (youtube-nocookie.com)</span>
      </button>
    </Frame>
  );
}
