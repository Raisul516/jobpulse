import { ImageResponse } from "next/og";

// The picture shown when someone shares a JobPulse link (LinkedIn, WhatsApp, Facebook).
// Next.js turns this into a PNG at build time and adds the og:image tag for us.
export const alt = "JobPulse — AI job matching and alerts for Bangladesh";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const FEATURES = ["600+ jobs from 7 sites", "Matched to your CV", "Ask in English or Bangla", "Deadline alerts"];

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "80px",
          background: "linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)",
          color: "white",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "24px" }}>
          <div
            style={{
              width: "88px",
              height: "88px",
              borderRadius: "22px",
              background: "#3b82f6",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "56px",
              fontWeight: 700,
            }}
          >
            J
          </div>
          <div style={{ fontSize: "84px", fontWeight: 700 }}>JobPulse</div>
        </div>
        <div style={{ fontSize: "44px", marginTop: "32px", color: "#cbd5e1" }}>
          AI job matching &amp; alerts for Bangladesh
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "16px", marginTop: "56px" }}>
          {FEATURES.map((f) => (
            <div
              key={f}
              style={{
                fontSize: "30px",
                padding: "12px 28px",
                borderRadius: "999px",
                background: "rgba(255,255,255,0.12)",
                border: "2px solid rgba(255,255,255,0.25)",
              }}
            >
              {f}
            </div>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
