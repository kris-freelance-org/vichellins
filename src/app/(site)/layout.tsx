import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { WhatsAppFloat } from "@/components/WhatsAppFloat";

// Set to false to restore the storefront after this temporary cover is removed.
const TEMPORARY_COVER_ENABLED = true;

export default function SiteLayout({ children }: LayoutProps<"/">) {
  if (TEMPORARY_COVER_ENABLED) {
    return (
      <main className="flex min-h-dvh flex-1 items-center justify-center bg-black px-6 py-12 text-center text-white">
        <h1 className="max-w-3xl break-words text-2xl font-semibold sm:text-4xl">
          this customer refused to pay
        </h1>
      </main>
    );
  }

  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-marine-900 focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>
      <Header />
      <main id="main" className="flex-1 bg-white text-foreground">
        {children}
      </main>
      <Footer />
      <WhatsAppFloat />
    </>
  );
}
