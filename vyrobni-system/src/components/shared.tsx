"use client";
import {
  useEffect,
  useRef,
  useContext,
  createContext,
  type ReactNode,
} from "react";
import { X, CheckCircle2, Clock3, AlertCircle } from "lucide-react";
import { Button } from "./ui/button";
export const FeedbackContext = createContext("");
export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}
export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: string;
}) {
  return <span className={`badge ${tone}`}>{children}</span>;
}
export function Progress({
  done,
  total,
  percent,
}: {
  done: number;
  total: number;
  percent: number;
}) {
  return (
    <div className="progress-wrap">
      <div className="progress-label">
        <span>
          <strong>{done}</strong> / {total} povinných listů
        </span>
        <b>{percent} %</b>
      </div>
      <div
        className="progress-track"
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Dokončení"
      >
        <div style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
export function Empty({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <Clock3 size={30} />
      <h3>{title}</h3>
      {children && <p>{children}</p>}
    </div>
  );
}
export function Message({
  error,
  children,
}: {
  error?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      role={error ? "alert" : "status"}
      className={`notice ${error ? "error" : "success"}`}
    >
      {error ? <AlertCircle size={20} /> : <CheckCircle2 size={20} />}
      <span>{children}</span>
    </div>
  );
}
export function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const error = useContext(FeedbackContext);
  useEffect(() => {
    const dialog = ref.current;
    const prior = document.activeElement as HTMLElement;
    dialog?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      dialog?.close();
      document.body.style.overflow = "";
      prior?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="modal"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      aria-labelledby="modal-heading"
    >
      <div className="modal-header">
        <h2 id="modal-heading">{title}</h2>
        <Button
          variant="ghost"
          size="icon"
          onClick={onClose}
          aria-label="Zavřít"
        >
          <X />
        </Button>
      </div>
      {error && <Message error>{error}</Message>}
      {children}
    </dialog>
  );
}
