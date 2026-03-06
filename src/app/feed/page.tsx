import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { FeedContainer } from "@/components/feed/FeedContainer";

export const revalidate = 3600; // ISR: revalidate every hour

export default function FeedPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1 max-w-3xl mx-auto w-full px-4 py-6">
        <div className="mb-4">
          <h1 className="text-2xl font-bold tracking-tight">
            Discover Repos
          </h1>
          <p className="text-sm text-zinc-500 mt-1">
            AI-curated GitHub discoveries, updated daily
          </p>
        </div>
        <FeedContainer />
      </main>
      <Footer />
    </div>
  );
}
