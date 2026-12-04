export default function LoadingScreen() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas">
      <div className="flex items-center gap-3 text-sm font-medium text-muted">
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-brand/20 border-t-brand" />
        Restoring your secure session…
      </div>
    </main>
  );
}
