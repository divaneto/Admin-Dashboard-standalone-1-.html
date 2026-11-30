import { getSessionUserId } from "@/lib/auth";
import {
  createTeamUserAction,
  deleteTeamUserAction,
  setOwnPasswordAction,
  listTeamUsersForPage,
} from "@/lib/actions";
import { DeleteButton } from "@/components/DeleteButton";

const ERROR_MESSAGES: Record<string, string> = {
  missing_fields: "Email and password are required.",
  email_in_use: "That email already has an account.",
  last_account: "Can't delete the last remaining account.",
  password_too_short: "Password must be at least 6 characters.",
};

export default async function TeamPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const [users, currentUserId] = await Promise.all([listTeamUsersForPage(), getSessionUserId()]);

  return (
    <div className="max-w-2xl space-y-4">
      <div>
        <h1 className="text-xl font-bold">Team</h1>
        <p className="text-sm text-gray-500">Manage who can log in to this workspace.</p>
      </div>

      {error ? (
        <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {ERROR_MESSAGES[error] || "Something went wrong."}
        </div>
      ) : null}

      <div className="card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 text-left text-xs uppercase text-gray-500">
              <th className="py-2">Email</th>
              <th className="py-2">Created</th>
              <th className="py-2"></th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b border-gray-100 last:border-0">
                <td className="py-2 font-medium">
                  {u.email}
                  {u.id === currentUserId ? <span className="ml-2 text-xs text-gray-400">(you)</span> : null}
                </td>
                <td className="py-2 text-gray-600">{new Date(u.created_at).toLocaleDateString("en-IE")}</td>
                <td className="py-2 text-right">
                  <DeleteButton
                    action={deleteTeamUserAction.bind(null, u.id)}
                    confirmText={`Remove ${u.email}? They will no longer be able to log in. This cannot be undone.`}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h2 className="mb-3 text-sm font-semibold">Add an account</h2>
        <form action={createTeamUserAction} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Email</label>
            <input name="email" type="email" required className="input" />
          </div>
          <div>
            <label className="label">Password</label>
            <input name="password" type="password" required minLength={6} className="input" />
          </div>
          <div className="sm:col-span-2 flex justify-end">
            <button type="submit" className="btn-primary">Add account</button>
          </div>
        </form>
      </div>

      <div className="card">
        <h2 className="mb-3 text-sm font-semibold">Change my password</h2>
        <form action={setOwnPasswordAction} className="flex flex-wrap items-end gap-4">
          <div>
            <label className="label">New password</label>
            <input name="password" type="password" required minLength={6} className="input" />
          </div>
          <button type="submit" className="btn-primary">Update password</button>
        </form>
      </div>
    </div>
  );
}
