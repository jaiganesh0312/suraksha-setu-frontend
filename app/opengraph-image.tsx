import { ImageResponse } from "next/og";

export const alt = "SurakshaSetu — AI Health Insurance Copilot & Claims Portal";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const tags = ["Next.js", "FastAPI", "AWS Bedrock", "pgvector RAG", "MCP"];

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background:
            "linear-gradient(135deg, #101624 0%, #141b2d 55%, #3d1f26 100%)",
          color: "#f8fafc",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 64,
              height: 64,
              borderRadius: 16,
              background: "#1c2438",
              border: "2px solid rgba(255, 90, 78, 0.45)",
            }}
          >
            <svg width="42" height="36" viewBox="0 0 44 36" fill="none">
              <path
                d="M2 29Q22 -15 42 29M9 31Q22 1 35 31M16 33Q22 18 28 33"
                stroke="#ff5a4e"
                strokeWidth="4"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <div style={{ fontSize: 28, color: "#b7c0d0" }}>
            surakshasetu.jgtumkar.in
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div
            style={{
              fontSize: 84,
              fontWeight: 800,
              letterSpacing: -2,
              lineHeight: 1,
            }}
          >
            SurakshaSetu
          </div>
          <div style={{ fontSize: 38, color: "#ff7469", fontWeight: 600 }}>
            AI Health Insurance Copilot &amp; Claims Portal
          </div>
          <div
            style={{
              fontSize: 25,
              color: "#d4dae6",
              maxWidth: 960,
              lineHeight: 1.4,
            }}
          >
            Compare health plans with cited policy clauses, manage enrollment
            and Razorpay payments, and file S3-backed claims with AI checklists.
          </div>
        </div>

        <div style={{ display: "flex", gap: 14 }}>
          {tags.map((tag) => (
            <div
              key={tag}
              style={{
                display: "flex",
                padding: "10px 22px",
                borderRadius: 999,
                border: "2px solid rgba(255, 90, 78, 0.42)",
                background: "rgba(255, 90, 78, 0.1)",
                color: "#ffd1cc",
                fontSize: 24,
                fontWeight: 600,
              }}
            >
              {tag}
            </div>
          ))}
        </div>
      </div>
    ),
    { ...size },
  );
}
