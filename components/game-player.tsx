"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import type { Game } from "@/lib/data";
import { useSession } from "@/components/session-provider";
import { EngineCanvas, type EngineCanvasHandle } from "@/components/games/engine-canvas";
import { PerfOverlay } from "@/components/games/perf-overlay";
import { TouchPad } from "@/components/games/touch-pad";
import { ENGINES } from "@/lib/games/registry";
import { DEFAULT_SKIN, SKINS, isSkinId, skinStorageKey, type SkinId } from "@/lib/games/skins";
import type { EngineStatExtra, EngineStats } from "@/lib/games/types";
import { submitScore } from "@/app/juegos/[id]/jugar/actions";

const fmt = (n: number) => n.toLocaleString("es-ES");

// Mayúsculas y solo A-Z, 0-9 y _, máximo 10 caracteres.
const cleanName = (v: string) =>
  v
    .toUpperCase()
    .replace(/[^A-Z0-9_]/g, "")
    .slice(0, 10);

type SaveStatus = "idle" | "saved" | "invalid" | "name_taken" | "error";

export function GamePlayer({ game }: { game: Game }) {
  const { user } = useSession();
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [paused, setPaused] = useState(false);
  const [over, setOver] = useState(false);
  const [nameInput, setNameInput] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [saving, startSaving] = useTransition();
  // Solo con motor real: nivel y valores extra que emite el motor.
  const [engineLevel, setEngineLevel] = useState(1);
  const [extras, setExtras] = useState<EngineStatExtra[]>([]);
  const engineRef = useRef<EngineCanvasHandle>(null);
  // Skin del motor. Empieza en DEFAULT_SKIN (igual en SSR e hidratación) y
  // tras montar se recupera la guardada para este juego.
  const [skin, setSkin] = useState<SkinId>(DEFAULT_SKIN);
  // Overlay de rendimiento (SPEC 17): solo con `?perf=1` y motor real. `false` en servidor.
  const [perfEnabled, setPerfEnabled] = useState(false);

  const engine = game.engine ? ENGINES[game.engine] : null;
  const hasEngine = engine !== null;
  const showLives = engine?.hasLives ?? true;
  const showSkins = engine?.supportsSkins ?? false;
  const touchControls = engine?.touchControls;

  // Con sesión, el alias es fijo (el servidor lo vuelve a leer al guardar).
  // Como invitado, nombre editable en el modal.
  const name = user ? user.name : (nameInput ?? "INVITADO");
  // Motor real: nivel del motor. Arena simulada: derivado de la puntuación
  // (sube cada 2.500 puntos).
  const level = hasEngine ? engineLevel : 1 + Math.floor(score / 2500);

  useEffect(() => {
    if (hasEngine || over || paused) return;
    // El azar vive solo dentro del intervalo, nunca en el render.
    const t = setInterval(() => setScore((s) => s + Math.floor(10 + Math.random() * 90)), 220);
    return () => clearInterval(t);
  }, [hasEngine, over, paused]);

  // Pausa automática (SPEC 13): al ocultar la pestaña o girar el dispositivo.
  // Nunca reanuda sola; con el modal de fin abierto no hay nada que pausar.
  const overRef = useRef(over);
  useEffect(() => {
    overRef.current = over;
  });
  useEffect(() => {
    const pause = () => {
      if (!overRef.current) setPaused(true);
    };
    const onVisibility = () => {
      if (document.hidden) pause();
    };
    const orientation = window.matchMedia("(orientation: portrait)");
    document.addEventListener("visibilitychange", onVisibility);
    orientation.addEventListener("change", pause);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      orientation.removeEventListener("change", pause);
    };
  }, []);

  useEffect(() => {
    if (!showSkins) return;
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(skinStorageKey(game.id));
    } catch {
      // localStorage bloqueado: la skin funciona solo en memoria.
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lectura única de localStorage tras montar, para no romper la hidratación
    if (isSkinId(saved)) setSkin(saved);
  }, [showSkins, game.id]);

  useEffect(() => {
    if (!hasEngine) return;
    const perf = new URLSearchParams(window.location.search).get("perf") === "1";
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lectura única de la URL tras montar, para no romper la hidratación
    setPerfEnabled(perf);
  }, [hasEngine]);

  const chooseSkin = (next: SkinId) => {
    setSkin(next);
    try {
      localStorage.setItem(skinStorageKey(game.id), next);
    } catch {
      // localStorage bloqueado o sin cuota: no se persiste.
    }
  };

  const onStats = (stats: EngineStats) => {
    setScore(stats.score);
    setLives(stats.lives);
    setEngineLevel(stats.level);
    setExtras(stats.extras ?? []);
  };

  const onGameOver = (finalScore: number) => {
    setScore(finalScore);
    setPaused(false);
    setOver(true);
  };

  // P / Escape desde el motor. Con el modal abierto no hay nada que pausar.
  const onPauseRequest = () => {
    if (!over) setPaused((p) => !p);
  };

  const finish = () => {
    // El motor llama a onGameOver con la puntuación real.
    if (hasEngine) engineRef.current?.end();
    else setOver(true);
  };

  const save = () => {
    startSaving(async () => {
      try {
        const res = await submitScore({ gameId: game.id, name, score });
        setSaveStatus(res.status);
      } catch {
        // Red caída o servidor inalcanzable.
        setSaveStatus("error");
      }
    });
  };

  const restart = () => {
    setScore(0);
    setLives(3);
    setEngineLevel(1);
    setExtras([]);
    setPaused(false);
    setOver(false);
    setSaveStatus("idle");
    engineRef.current?.reset();
  };

  return (
    <div className="av-player fade-in">
      <div className="player-hud">
        <div className="hud-stats">
          <div className="hud-stat">
            <div className="l">Jugador</div>
            <div className="v" style={{ color: "var(--ink)" }}>
              {name}
            </div>
          </div>
          <div className="hud-stat">
            <div className="l">Puntuación</div>
            <div className="v">{fmt(score)}</div>
          </div>
          <div className="hud-stat lives">
            <div className="l">Vidas</div>
            <div className="v">{(showLives && "♥ ".repeat(lives).trim()) || "—"}</div>
          </div>
          <div className="hud-stat level">
            <div className="l">Nivel</div>
            <div className="v">{String(level).padStart(2, "0")}</div>
          </div>
          {extras.map((x) => (
            <div key={x.key} className={x.key === "triple" ? "hud-stat triple" : "hud-stat"}>
              <div className="l">{x.label}</div>
              <div className="v">{x.value}</div>
            </div>
          ))}
        </div>
        <div className="hud-actions">
          <button
            type="button"
            className="btn yellow"
            onClick={(e) => {
              setPaused((p) => !p);
              // Sin foco, Espacio no vuelve a activar el botón mientras se juega.
              e.currentTarget.blur();
            }}
          >
            {paused ? "REANUDAR" : "PAUSA"}
          </button>
          <button
            type="button"
            className="btn magenta"
            onClick={(e) => {
              finish();
              e.currentTarget.blur();
            }}
          >
            FIN
          </button>
          <Link href={`/juegos/${game.id}`} className="btn ghost">
            SALIR
          </Link>
        </div>
      </div>

      <div className={touchControls ? "player-stage has-pad" : "player-stage"}>
        <div className="crt">
          <div className="crt-screen">
            {engine ? (
              <EngineCanvas
                ref={engineRef}
                engine={engine}
                paused={paused}
                skin={skin}
                onStats={onStats}
                onGameOver={onGameOver}
                onPauseRequest={onPauseRequest}
              />
            ) : (
              <div className="game-arena">
                <div className="grid-floor"></div>
                <div className="enemy e1"></div>
                <div className="enemy e2"></div>
                <div className="enemy e3"></div>
                <div className="player-ship"></div>
              </div>
            )}
            {engine && perfEnabled && (
              <PerfOverlay read={() => engineRef.current?.getPerf() ?? null} />
            )}
            {paused && (
              <div className="crt-content" style={{ background: "rgba(0,0,0,0.6)", zIndex: 5 }}>
                <div>
                  <div className="pixel neon-yellow" style={{ fontSize: 22 }}>
                    EN PAUSA
                  </div>
                  <div
                    className="mono"
                    style={{
                      fontSize: 11,
                      color: "var(--ink-dim)",
                      marginTop: 10,
                      letterSpacing: "0.16em",
                    }}
                  >
                    PULSA REANUDAR PARA CONTINUAR
                  </div>
                </div>
              </div>
            )}
          </div>
          <div className="crt-bottom">
            <span className="led">SEÑAL OK</span>
            <span>{game.title} · CRT-83 · 60 HZ</span>
            <span>CARGA · 1MB</span>
          </div>
        </div>
        {touchControls && (
          <TouchPad
            controls={touchControls}
            onInput={(action, pressed) => engineRef.current?.input(action, pressed)}
            disabled={paused || over}
          />
        )}
      </div>

      {showSkins && (
        <div className="skin-picker" role="group" aria-label="Skin del juego">
          <span className="skin-picker-label">MODO DE PANTALLA</span>
          <div className="skin-picker-options">
            {SKINS.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`skin-opt skin-${s.id}`}
                aria-pressed={skin === s.id}
                onClick={(e) => {
                  chooseSkin(s.id);
                  // Sin foco, Espacio no vuelve a activar la opción mientras se juega.
                  e.currentTarget.blur();
                }}
              >
                <span className="skin-swatch" aria-hidden="true" />
                {s.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {over && (
        <div className="modal-bd">
          <div className="modal">
            <h2>FIN DEL JUEGO</h2>
            <div className="final-label">PUNTUACIÓN FINAL</div>
            <div className="final">{fmt(score)}</div>
            {saveStatus !== "saved" ? (
              <>
                <div className="input-row">
                  {user ? (
                    <div className="save-as" title="Guardas con el alias de tu cuenta">
                      {user.name}
                    </div>
                  ) : (
                    <input
                      value={name}
                      onChange={(e) => setNameInput(cleanName(e.target.value))}
                      placeholder="TUS INICIALES"
                      maxLength={10}
                      disabled={saving}
                      aria-label="Nombre para el salón de la fama"
                    />
                  )}
                  <button type="button" className="btn yellow" onClick={save} disabled={saving}>
                    {saving ? "GUARDANDO..." : "GUARDAR PUNTUACIÓN"}
                  </button>
                </div>
                {!saving && saveStatus === "invalid" && (
                  <div className="save-msg" role="alert">
                    NOMBRE NO VÁLIDO: 1-10 CARACTERES A-Z, 0-9 O _
                  </div>
                )}
                {!saving && saveStatus === "name_taken" && (
                  <div className="save-msg" role="alert">
                    ESE ALIAS ES DE UN JUGADOR REGISTRADO
                  </div>
                )}
                {!saving && saveStatus === "error" && (
                  <div className="save-msg" role="alert">
                    NO SE PUDO GUARDAR. INTÉNTALO DE NUEVO
                  </div>
                )}
              </>
            ) : (
              <div className="save-done">
                <div className="toast-saved">▸ PUNTUACIÓN GUARDADA_</div>
                <Link href={`/salon?juego=${game.id}`} className="btn ghost">
                  VER SALÓN DE LA FAMA
                </Link>
              </div>
            )}
            <div className="actions">
              <button type="button" className="btn" onClick={restart}>
                JUGAR DE NUEVO
              </button>
              <Link href="/biblioteca" className="btn magenta">
                VOLVER AL VAULT
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
