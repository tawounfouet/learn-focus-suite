import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import type { WidgetHandle } from "@friendlycaptcha/sdk";

export interface CaptchaWidgetHandle {
  /** Relance le contrôle : un jeton n'est vérifiable qu'une fois, à refaire après chaque envoi. */
  reset: () => void;
}

interface Props {
  sitekey: string;
  endpoint: "eu" | "global";
  /** Jeton à envoyer à l'API, ou `null` tant que le contrôle n'est pas terminé (ou a expiré). */
  onToken: (token: string | null) => void;
}

/**
 * Widget Friendly Captcha (preuve de travail, sans cookie ni image à déchiffrer). Le SDK est chargé
 * à la demande, uniquement sur la page d'inscription ; ses cadres viennent de *.frcapi.com (CSP).
 */
export const CaptchaWidget = forwardRef<CaptchaWidgetHandle, Props>(function CaptchaWidget(
  { sitekey, endpoint, onToken },
  ref,
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetRef = useRef<WidgetHandle | null>(null);
  const onTokenRef = useRef(onToken);
  onTokenRef.current = onToken;

  useImperativeHandle(ref, () => ({
    reset: () => {
      onTokenRef.current(null);
      widgetRef.current?.reset();
    },
  }));

  useEffect(() => {
    let cancelled = false;
    const container = containerRef.current;
    if (!container) return;
    // Le SDK retire son élément à la destruction : on lui en donne un, distinct du conteneur React.
    const element = document.createElement("div");
    element.className = "frc-captcha";
    container.appendChild(element);

    void import("@friendlycaptcha/sdk").then(({ FriendlyCaptchaSDK }) => {
      if (cancelled) return;
      const sdk = new FriendlyCaptchaSDK({ apiEndpoint: endpoint });
      const dark = document.documentElement.classList.contains("dark");
      const widget = sdk.createWidget({
        element,
        sitekey,
        apiEndpoint: endpoint,
        language: "fr",
        startMode: "focus",
        theme: dark ? "dark" : "light",
        formFieldName: null,
      });
      widgetRef.current = widget;
      widget.addEventListener("frc:widget.complete", (event) => onTokenRef.current(event.detail.response));
      widget.addEventListener("frc:widget.expire", () => onTokenRef.current(null));
      widget.addEventListener("frc:widget.error", () => onTokenRef.current(null));
    });

    return () => {
      cancelled = true;
      widgetRef.current?.destroy();
      widgetRef.current = null;
      element.remove();
    };
  }, [sitekey, endpoint]);

  return <div ref={containerRef} className="min-h-[68px]" data-testid="captcha-widget" />;
});
