import { ensureSchema, queryOne } from "@/lib/db";
import { updateBrandingAction } from "@/lib/actions";

export default async function BrandingPage() {
  await ensureSchema();
  const branding = await queryOne<{ company_name: string; logo_mime: string | null; logo_url: string | null }>(
    "SELECT company_name, logo_mime, logo_url FROM company_branding WHERE id=1"
  );

  return (
    <div className="max-w-lg space-y-4">
      <h1 className="text-xl font-bold">Company branding</h1>
      <div className="card">
        <form action={updateBrandingAction} encType="multipart/form-data" className="space-y-4">
          <div>
            <label className="label">Company name</label>
            <input name="company_name" defaultValue={branding?.company_name} className="input" />
          </div>
          <div>
            <label className="label">Company logo</label>
            {branding?.logo_mime || branding?.logo_url ? (
              <img src="/api/branding-logo" alt="Current logo" className="mb-2 h-12 w-12 rounded object-contain" />
            ) : null}
            <input name="logo" type="file" accept="image/*" className="input" />
            <div className="mt-1 text-xs text-gray-400">Up to 25 MB</div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="submit" className="btn-primary">Save branding</button>
          </div>
        </form>
      </div>
    </div>
  );
}
