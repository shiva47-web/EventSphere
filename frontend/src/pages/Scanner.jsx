import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2 } from "lucide-react";
import { api } from "../core";

export default function Scanner({ event, onEntry, onExpired }) {
  const [id, setId] = useState(""),
    [valid, setValid] = useState(null),
    [message, setMessage] = useState(null);
  const [scanning, setScanning] = useState(false),
    [busy, setBusy] = useState(false);
  const video = useRef(null),
    stream = useRef(null),
    loop = useRef(null),
    epoch = useRef(0),
    locked = useRef(false);
  const stop = useCallback(() => {
    epoch.current++;
    clearTimeout(loop.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    setScanning(false);
  }, []);
  useEffect(() => {
    const hide = () => {
      if (document.hidden) stop();
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      stop();
    };
  }, [stop]);
  function fail(err) {
    if (err.status === 401) onExpired();
    setMessage({ bad: true, text: err.message });
  }
  async function check(code, confirm = false) {
    if (locked.current) return;
    stop();
    const key = code.trim().toUpperCase();
    setId(key);
    setMessage(null);
    setValid(null);
    if (!/^[0-9A-F]{16}$/.test(key)) {
      fail(new Error("Enter or scan a 16-character EventSphere pass ID."));
      return;
    }
    locked.current = true;
    setBusy(true);
    try {
      const result = await api(confirm ? "checkin" : "verify", {
        event: event.id,
        id: key,
      });
      if (confirm) {
        setMessage({ text: "Checked in · " + result.name });
        setId("");
        onEntry();
      } else setValid({ id: key, name: result.name });
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
      locked.current = false;
    }
  }
  async function camera() {
    if (scanning) {
      stop();
      return;
    }
    const active = ++epoch.current;
    setScanning(true);
    setValid(null);
    setId("");
    setMessage(null);
    function unavailable() {
      if (active !== epoch.current) return;
      stop();
      fail(
        new Error(
          "Camera unavailable. Allow camera access in your browser or type the registration ID below.",
        ),
      );
    }
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      if (epoch.current !== active) {
        media.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = media;
      const v = video.current;
      v.srcObject = media;
      await v.play();
      const { default: read } = await import("jsqr");
      const canvas = document.createElement("canvas"),
        ctx = canvas.getContext("2d", { willReadFrequently: true });
      function frame() {
        if (epoch.current !== active) return;
        try {
          if (v.readyState >= 2 && v.videoWidth) {
            const scale = Math.min(
              1,
              800 / Math.max(v.videoWidth, v.videoHeight),
            );
            const w = (canvas.width = Math.round(v.videoWidth * scale)),
              h = (canvas.height = Math.round(v.videoHeight * scale));
            ctx.drawImage(v, 0, 0, w, h);
            const code = read(ctx.getImageData(0, 0, w, h).data, w, h);
            if (code?.data) {
              check(code.data);
              return;
            }
          }
          loop.current = setTimeout(frame, 200);
        } catch {
          unavailable();
        }
      }
      frame();
    } catch {
      unavailable();
    }
  }
  return (
    <section className="panel form-panel scanner">
      <span className="section-label">ENTRY DESK</span>
      <h2>Verify entry pass</h2>
      <p>
        {event.title} · {event.location}
      </p>
      <video ref={video} playsInline muted hidden={!scanning} />
      <button
        className="secondary"
        type="button"
        disabled={busy}
        onClick={camera}
      >
        <Camera size={18} />
        {scanning ? "Stop camera" : "Scan QR code"}
      </button>
      <form
        className="fields d-grid"
        onSubmit={(ev) => {
          ev.preventDefault();
          check(id);
        }}
      >
        <label>
          Registration ID
          <input
            required
            placeholder="16-character ID"
            autoComplete="off"
            maxLength={24}
            disabled={busy}
            value={id}
            onChange={(ev) => {
              stop();
              setId(ev.target.value);
              setValid(null);
              setMessage(null);
            }}
          />
        </label>
        {!valid && (
          <button className="primary" disabled={busy}>
            {busy ? "Checking…" : "Verify pass"}
          </button>
        )}
      </form>
      {valid && (
        <div className="notice verified">
          <h3>
            <CheckCircle2 size={18} /> Valid pass · {valid.name}
          </h3>
          <p>Match the name with the attendee’s ID before confirming.</p>
          <button
            className="primary"
            disabled={busy}
            onClick={() => check(valid.id, true)}
          >
            Confirm check-in
          </button>
        </div>
      )}
      {message && (
        <p
          role={message.bad ? "alert" : "status"}
          className={"notice " + (message.bad ? "danger" : "verified")}
        >
          {message.text}
        </p>
      )}
    </section>
  );
}
