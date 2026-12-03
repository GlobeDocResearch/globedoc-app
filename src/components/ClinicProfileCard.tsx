import { useState } from "react";
import { Pencil } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { COUNTRIES } from "@/lib/countries";
import {
  CLINIC_STATUS_LABELS,
  CLINIC_TYPE_LABELS,
  CLINIC_TYPES,
  clinicProfileUpdateSchema,
  type ClinicType,
} from "@/lib/clinic";
import type { UserClinicSummary } from "@/lib/clinic.functions";

export function ClinicProfileCard({
  clinic,
  canEdit,
  onSave,
}: {
  clinic: UserClinicSummary;
  canEdit: boolean;
  onSave: (values: { clinicId: string; name: string; country: string; city: string; clinicType: ClinicType }) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(clinic.name);
  const [country, setCountry] = useState(clinic.country);
  const [city, setCity] = useState(clinic.city);
  const [clinicType, setClinicType] = useState<ClinicType>(clinic.clinicType);
  const [saving, setSaving] = useState(false);

  const startEdit = () => {
    setName(clinic.name);
    setCountry(clinic.country);
    setCity(clinic.city);
    setClinicType(clinic.clinicType);
    setEditing(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = clinicProfileUpdateSchema.safeParse({
      clinicId: clinic.id,
      name,
      country,
      city,
      clinicType,
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Please check the clinic details.");
      return;
    }
    setSaving(true);
    try {
      await onSave(parsed.data);
      setEditing(false);
      toast.success("Clinic profile updated.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save changes.");
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    "w-full rounded-full border border-input bg-card px-4 py-2.5 text-sm text-foreground outline-none transition-colors focus:border-hub-navy";

  return (
    <section className="workspace-card bg-card p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="workspace-heading text-xl">Clinic profile</h2>
        {canEdit && !editing && (
          <Button
            variant="outline"
            type="button"
            onClick={startEdit}
            className="h-9 rounded-full border-hub-navy px-4 text-sm font-medium text-hub-navy hover:bg-hub-highlight"
          >
            <Pencil className="mr-1.5 h-4 w-4" />
            Edit
          </Button>
        )}
      </div>

      {editing ? (
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="edit-clinic-name" className="mb-1.5 block text-sm font-medium text-hub-ink">
              Clinic name
            </label>
            <input id="edit-clinic-name" type="text" required value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="edit-clinic-country" className="mb-1.5 block text-sm font-medium text-hub-ink">
                Country
              </label>
              <select id="edit-clinic-country" required value={country} onChange={(e) => setCountry(e.target.value)} className={inputClass}>
                <option value="">Select country</option>
                {COUNTRIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="edit-clinic-city" className="mb-1.5 block text-sm font-medium text-hub-ink">
                City
              </label>
              <input id="edit-clinic-city" type="text" required value={city} onChange={(e) => setCity(e.target.value)} className={inputClass} />
            </div>
          </div>
          <div>
            <label htmlFor="edit-clinic-type" className="mb-1.5 block text-sm font-medium text-hub-ink">
              Type
            </label>
            <select
              id="edit-clinic-type"
              value={clinicType}
              onChange={(e) => setClinicType(e.target.value as ClinicType)}
              className={inputClass}
            >
              {CLINIC_TYPES.map((ct) => (
                <option key={ct} value={ct}>{CLINIC_TYPE_LABELS[ct]}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button variant="plain" type="submit" disabled={saving} className="workspace-action h-10 px-6 text-sm font-medium">
              {saving ? "Saving…" : "Save changes"}
            </Button>
            <Button
              variant="outline"
              type="button"
              onClick={() => setEditing(false)}
              className="h-10 rounded-full border-hub-navy px-5 text-sm font-medium text-hub-navy hover:bg-hub-highlight"
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <dl className="mt-5 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">Clinic name</dt>
            <dd data-no-translate className="mt-1 font-medium text-hub-ink">{clinic.name}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Type</dt>
            <dd className="mt-1 font-medium text-hub-ink">{CLINIC_TYPE_LABELS[clinic.clinicType]}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">City</dt>
            <dd data-no-translate className="mt-1 font-medium text-hub-ink">{clinic.city}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Country</dt>
            <dd data-no-translate className="mt-1 font-medium text-hub-ink">{clinic.country}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Status</dt>
            <dd className="mt-1">
              <span className="inline-flex rounded-full bg-hub-highlight px-2.5 py-0.5 text-xs font-semibold text-hub-navy">
                {CLINIC_STATUS_LABELS[clinic.status]}
              </span>
            </dd>
          </div>
        </dl>
      )}
    </section>
  );
}