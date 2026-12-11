// Two-column layout for the login, register and change-password pages: crossfading
// city photos (random start) beside the form. The photo column is hidden on small screens.
import { AuthPhotos } from "./auth-photos";

export function AuthShell({
  title,
  description,
  children,
}: {
  title: string;
  description: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-2 lg:py-14">
      <div className="relative hidden min-h-[36rem] overflow-hidden rounded-3xl bg-muted lg:block">
        <AuthPhotos />
      </div>
      <div className="flex flex-col justify-center lg:px-8">
        <div className="mx-auto w-full max-w-md">
          <h1 className="text-4xl font-medium">{title}</h1>
          <p className="mt-2 mb-8 text-muted-foreground">{description}</p>
          {children}
        </div>
      </div>
    </div>
  );
}
