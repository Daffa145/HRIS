import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "KaryaSync HRIS",
    short_name: "KaryaSync",
    description:
      "Platform absensi QR Kiosk, GPS Geofencing, jadwal shift, cuti, dan payroll multi-cabang.",
    start_url: "/employee/scan",
    display: "standalone",
    background_color: "#F4F5F7",
    theme_color: "#0B1120",
    orientation: "portrait",
    icons: [
      {
        src: "/api/public/favicon",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/api/public/favicon",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
