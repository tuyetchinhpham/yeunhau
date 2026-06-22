import { Quicksand } from "next/font/google";
import "./globals.css";

const quicksand = Quicksand({
  subsets: ["latin", "vietnamese"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-quicksand",
});

export const metadata = {
  title: "Yêu Nhau 💖 Chingoaniu & Mạnh đẹp trai",
  description: "Nơi lưu giữ tình yêu và những khoảnh khắc ngọt ngào của chúng mình.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="vi" className={`${quicksand.variable}`}>
      <body className="antialiased">{children}</body>
    </html>
  );
}
