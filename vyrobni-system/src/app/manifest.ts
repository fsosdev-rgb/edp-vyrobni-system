import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Výrobní systém",
    short_name: "Výroba",
    description: "Elektronická výrobní průvodka",
    start_url: "/",
    display: "standalone",
    background_color: "#f5f7fa",
    theme_color: "#132e52",
    lang: "cs",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-maskable.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
