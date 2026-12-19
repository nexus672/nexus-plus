import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { CONTENT } from "../content";
import { ArrowUpRight } from "./Icons";
import s from "./Chatbot.module.css";

type Message = {
  id: number;
  role: "bot" | "user" | "summary";
  text: string;
};

type Profile = {
  type?: string;
  area?: string;
  stage?: string;
};

type Step = 1 | 2 | 3 | 4 | 5;

const BOT_DELAY = 350;

type ChatbotProps = {
  hidden?: boolean;
};

function Orb({ small = false }: { small?: boolean }) {
  return (
    <span className={small ? `${s.orb} ${s.orbSmall}` : s.orb} aria-hidden="true">
      <span className={`${s.orbBlob} ${s.orbBlob1}`} />
      <span className={`${s.orbBlob} ${s.orbBlob2}`} />
      <span className={`${s.orbBlob} ${s.orbBlob3}`} />
    </span>
  );
}

export function Chatbot({ hidden = false }: ChatbotProps) {
  const copy = CONTENT.chatbot;
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>(1);
  const [typing, setTyping] = useState(false);
  const [profile, setProfile] = useState<Profile>({});
  const [contact, setContact] = useState("");
  const [messages, setMessages] = useState<Message[]>(() => [
    { id: 1, role: "bot", text: copy.step1.prompt },
  ]);

  const msgIdRef = useRef(2);
  const timerRef = useRef<number | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearTimer();
  }, []);

  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => {
      const el = bodyRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    });
    return () => cancelAnimationFrame(id);
  }, [open, messages, typing, step]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  if (hidden) return null;

  const pushBotWithDelay = (newMessages: Omit<Message, "id">[], nextStep: Step) => {
    clearTimer();
    setTyping(true);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setTyping(false);
      setMessages((prev) => [
        ...prev,
        ...newMessages.map((m) => ({ ...m, id: msgIdRef.current++ })),
      ]);
      setStep(nextStep);
    }, BOT_DELAY);
  };

  const handleRestart = () => {
    clearTimer();
    setTyping(false);
    setProfile({});
    setContact("");
    setStep(1);
    msgIdRef.current = 2;
    setMessages([{ id: 1, role: "bot", text: copy.step1.prompt }]);
  };

  const handleSelectOption = (option: string) => {
    if (typing) return;
    setMessages((prev) => [...prev, { id: msgIdRef.current++, role: "user", text: option }]);

    if (step === 1) {
      setProfile((prev) => ({ ...prev, type: option }));
      pushBotWithDelay([{ role: "bot", text: copy.step2.prompt }], 2);
    } else if (step === 2) {
      setProfile((prev) => ({ ...prev, area: option }));
      pushBotWithDelay([{ role: "bot", text: copy.step3.prompt }], 3);
    } else if (step === 3) {
      const nextProfile = { ...profile, stage: option };
      setProfile(nextProfile);
      const summaryText = `${nextProfile.type ?? ""} · ${nextProfile.area ?? ""} · ${option}`;
      pushBotWithDelay(
        [
          { role: "summary", text: summaryText },
          { role: "bot", text: copy.step4.prompt },
        ],
        4
      );
    }
  };

  const handleSubmitContact = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const value = contact.trim();
    if (!value || typing) return;
    setMessages((prev) => [...prev, { id: msgIdRef.current++, role: "user", text: value }]);
    setContact("");
    pushBotWithDelay([{ role: "bot", text: copy.confirmation.message }], 5);
  };

  const currentOptions =
    !typing && step === 1
      ? copy.step1.options
      : !typing && step === 2
        ? copy.step2.options
        : !typing && step === 3
          ? copy.step3.options
          : [];

  if (!open) {
    return (
      <button
        type="button"
        className={s.trigger}
        aria-label={copy.triggerLabel}
        onClick={() => setOpen(true)}
      >
        <Orb />
        <span>{copy.triggerLabel}</span>
      </button>
    );
  }

  return (
    <section className={s.window} aria-label={copy.headerTitle}>
      <header className={s.header}>
        <div className={s.headerInfo}>
          <div className={s.titleRow}>
            <Orb small />
            <h2 className={s.headerTitle}>{copy.headerTitle}</h2>
          </div>
          <p className={s.headerSubtitle}>{copy.headerSubtitle}</p>
        </div>

        <div className={s.headerActions}>
          <button
            type="button"
            className={s.iconBtn}
            aria-label="Reiniciar chat"
            onClick={handleRestart}
          >
            <svg
              className={s.actionIcon}
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.5}
              aria-hidden="true"
            >
              <path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9M13.5 2.5v3h-3" />
            </svg>
          </button>
          <button
            type="button"
            className={s.iconBtn}
            aria-label="Cerrar asistente"
            onClick={() => setOpen(false)}
          >
            <svg
              className={s.actionIcon}
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.5}
              aria-hidden="true"
            >
              <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
            </svg>
          </button>
        </div>
      </header>

      <div ref={bodyRef} className={s.body}>
        {messages.map((msg) => {
          if (msg.role === "summary") {
            return (
              <div key={msg.id} className={s.summary}>
                <span className={s.summaryTitle}>Perfil detectado</span>
                {msg.text}
              </div>
            );
          }
          return (
            <div
              key={msg.id}
              className={msg.role === "bot" ? `${s.msg} ${s.bot}` : `${s.msg} ${s.user}`}
            >
              {msg.text}
            </div>
          );
        })}

        {typing && (
          <div className={s.typing} aria-label="Escribiendo">
            <span className={s.typingDot} />
            <span className={s.typingDot} />
            <span className={s.typingDot} />
          </div>
        )}

        {currentOptions.length > 0 && (
          <div className={s.options}>
            {currentOptions.map((opt) => (
              <button
                key={opt}
                type="button"
                className={s.optionBtn}
                onClick={() => handleSelectOption(opt)}
              >
                {opt}
              </button>
            ))}
          </div>
        )}
      </div>

      {!typing && step === 4 && (
        <div className={s.footer}>
          <form className={s.form} onSubmit={handleSubmitContact}>
            <input
              type="text"
              required
              className={s.input}
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder={copy.step4.placeholder}
              aria-label="Correo o WhatsApp"
            />
            <button type="submit" className={s.sendBtn}>
              {copy.step4.submitLabel}
            </button>
          </form>
        </div>
      )}

      {!typing && step === 5 && (
        <div className={s.footer}>
          <Link
            to={copy.confirmation.ctaTo}
            className={s.ctaLink}
            onClick={() => setOpen(false)}
          >
            <span>{copy.confirmation.ctaLabel}</span>
            <ArrowUpRight className={s.ctaIcon} />
          </Link>
        </div>
      )}
    </section>
  );
}
