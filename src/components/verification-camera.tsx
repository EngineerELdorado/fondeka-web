"use client";
import { useEffect, useRef, useState } from "react";
import { Camera, RotateCcw } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { Modal } from "./ui";

export function VerificationCamera({
  title,
  selfie,
  format,
  onClose,
  onCapture,
}: {
  title: string;
  selfie: boolean;
  format: "jpg" | "png";
  onClose: () => void;
  onCapture: (file: File) => void;
}) {
  const { t } = useI18n();
  const video = useRef<HTMLVideoElement>(null);
  const alive = useRef(true);
  const [photo, setPhoto] = useState<{ file: File; url: string }>();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (photo) return;
    let active = true;
    let stream: MediaStream | undefined;
    setReady(false);
    setError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setError(
        t(
          "This browser cannot open the camera. Use a supported browser or the Fondeka app.",
          "Ce navigateur ne peut pas ouvrir la caméra. Utilisez un navigateur compatible ou l’application Fondeka.",
        ),
      );
      return;
    }
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: selfie ? "user" : "environment" }, audio: false })
      .then(async (result) => {
        stream = result;
        if (!active) {
          result.getTracks().forEach((track) => track.stop());
          return;
        }
        video.current!.srcObject = result;
        await video.current!.play();
        if (active) setReady(true);
      })
      .catch(() => {
        if (active)
          setError(
            t(
              "Camera unavailable. Allow camera access, then try again.",
              "Caméra indisponible. Autorisez l’accès à la caméra, puis réessayez.",
            ),
          );
      });
    return () => {
      active = false;
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [photo, selfie, t, attempt]);
  useEffect(
    () => () => {
      if (photo) URL.revokeObjectURL(photo.url);
    },
    [photo],
  );
  function capture() {
    const source = video.current;
    if (!source?.videoWidth || !source.videoHeight) return;
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 2000 / Math.max(source.videoWidth, source.videoHeight));
    canvas.width = Math.round(source.videoWidth * scale);
    canvas.height = Math.round(source.videoHeight * scale);
    canvas.getContext("2d")?.drawImage(source, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!alive.current) return;
        if (!blob) {
          setError(
            t("Couldn’t take the photo. Try again.", "Impossible de prendre la photo. Réessayez."),
          );
          return;
        }
        const file = new File([blob], `verification-photo.${format}`, { type: blob.type });
        setPhoto({ file, url: URL.createObjectURL(blob) });
      },
      format === "png" ? "image/png" : "image/jpeg",
      0.92,
    );
  }
  return (
    <Modal title={title} onClose={onClose} className="verification-camera">
      <p className="muted">
        {selfie
          ? t(
              "Keep your face visible and well lit.",
              "Gardez votre visage visible et bien éclairé.",
            )
          : t(
              "Place the entire document in the frame. Make sure the text is readable.",
              "Cadrez le document en entier. Assurez-vous que le texte est lisible.",
            )}
      </p>
      {photo ? (
        <img src={photo.url} alt={t("Photo to submit", "Photo à envoyer")} />
      ) : (
        <video
          ref={video}
          autoPlay
          muted
          playsInline
          aria-label={t("Camera preview", "Aperçu de la caméra")}
        />
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="form-actions">
        {photo ? (
          <>
            <button type="button" className="button secondary" onClick={() => setPhoto(undefined)}>
              <RotateCcw size={16} />
              {t("Retake", "Reprendre")}
            </button>
            <button type="button" className="button primary" onClick={() => onCapture(photo.file)}>
              {t("Use this photo", "Utiliser cette photo")}
            </button>
          </>
        ) : error ? (
          <button
            type="button"
            className="button secondary"
            onClick={() => setAttempt((value) => value + 1)}
          >
            <RotateCcw size={16} />
            {t("Try again", "Réessayer")}
          </button>
        ) : (
          <button
            type="button"
            className="button primary"
            disabled={!ready || !!error}
            onClick={capture}
          >
            <Camera size={16} />
            {t("Take photo", "Prendre la photo")}
          </button>
        )}
      </div>
    </Modal>
  );
}
