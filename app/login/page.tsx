import Image from "next/image";
import { loginAction } from "@/lib/actions";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <div className="flex min-h-screen items-center justify-center bg-navy-950 px-4">
      <div className="w-full max-w-sm rounded-xl bg-white p-8 shadow-lg">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center overflow-hidden rounded-lg bg-white shadow-sm">
            <Image src="/him-icon.svg" alt="H.I.M Construction" width={48} height={48} className="h-full w-full object-contain" />
          </div>
          <h1 className="text-lg font-bold text-navy-950">H.I.M Construction Ltd</h1>
          <p className="text-sm text-gray-500">Project CRM</p>
        </div>
        {error ? (
          <div className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            Incorrect email or password.
          </div>
        ) : null}
        <form action={loginAction} className="space-y-4">
          <div>
            <label className="label">Email</label>
            <input name="email" type="email" required className="input" autoFocus />
          </div>
          <div>
            <label className="label">Password</label>
            <input name="password" type="password" required className="input" />
          </div>
          <button type="submit" className="btn-primary w-full justify-center">
            Sign in
          </button>
        </form>
      </div>
    </div>
  );
}
