import React, { useCallback, useEffect, useRef, useState } from "react";
import welcomeDashboard from "../assets/ag-marketing-welcome-dashboard.png";

interface WelcomeScreenProps {
  onContinue: () => void;
}

export default function WelcomeScreen({ onContinue }: WelcomeScreenProps) {
  const artworkRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const [continueHotspot, setContinueHotspot] = useState<React.CSSProperties>();

  const updateContinueHotspot = useCallback(() => {
    const artwork = artworkRef.current;
    const image = imageRef.current;
    if (!artwork || !image?.naturalWidth || !image.naturalHeight) return;

    const scaleX = artwork.clientWidth / image.naturalWidth;
    const scaleY = artwork.clientHeight / image.naturalHeight;

    setContinueHotspot({
      left: 586 * scaleX,
      top: 599 * scaleY,
      width: 322 * scaleX,
      height: 73 * scaleY
    });
  }, []);

  useEffect(() => {
    const artwork = artworkRef.current;
    if (!artwork) return;

    const resizeObserver = new ResizeObserver(updateContinueHotspot);
    resizeObserver.observe(artwork);
    window.addEventListener("resize", updateContinueHotspot);
    updateContinueHotspot();

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener("resize", updateContinueHotspot);
    };
  }, [updateContinueHotspot]);

  return (
    <main className="welcome-screen">
      <div className="welcome-artwork" ref={artworkRef}>
        <img
          ref={imageRef}
          className="welcome-dashboard-image"
          src={welcomeDashboard}
          alt="AG Marketing Welcome Dashboard"
          onLoad={updateContinueHotspot}
        />
        <div className="welcome-effects" aria-hidden="true">
          <span className="welcome-logo-aura" />
          <span className="welcome-wave-ring welcome-wave-ring-one" />
          <span className="welcome-wave-ring welcome-wave-ring-two" />
          <span className="welcome-wave-ring welcome-wave-ring-three" />
        </div>
        <button
          className="welcome-continue"
          type="button"
          aria-label="Continue to AGM 360"
          onClick={onContinue}
          style={continueHotspot}
        >
          <span className="sr-only">Continue to AGM 360</span>
        </button>
      </div>
    </main>
  );
}
