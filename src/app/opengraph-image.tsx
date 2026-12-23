import { ImageResponse } from "next/og";

export const alt = "LendLoop — Borrow what you need. Lend what you don't.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        width: "100%",
        height: "100%",
        padding: 88,
        backgroundColor: "#f6f3ea",
        color: "#18332c",
      }}
    >
      <div
        style={{ display: "flex", alignItems: "center", gap: 22, fontSize: 42, fontWeight: 800 }}
      >
        <span
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: 68,
            height: 68,
            borderRadius: 20,
            backgroundColor: "#ef744b",
            color: "white",
          }}
        >
          L
        </span>
        LendLoop
      </div>
      <div
        style={{ marginTop: 54, fontSize: 72, lineHeight: 1.08, fontWeight: 800, maxWidth: 900 }}
      >
        Borrow what you need. Lend what you don&apos;t.
      </div>
      <div style={{ marginTop: 36, fontSize: 30, color: "#1f6b4f" }}>
        A neighborhood tool-lending board
      </div>
    </div>,
    size,
  );
}
