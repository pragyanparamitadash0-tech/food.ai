import { useState } from 'react';
import { Moon, Pencil, Plus, Sun, X } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { DietaryProfileData, ThemeOption, UserAccount } from '../types/foodscan.ts';

interface ProfileViewProps {
  user: UserAccount;
  profile: DietaryProfileData;
  onProfileSaved: (profile: DietaryProfileData) => void;
  onThemeChange: (theme: ThemeOption) => void;
  isOnboarding?: boolean;
  onCompleteOnboarding?: () => void;
}

const COMMON_ALLERGENS = [
  'peanuts',
  'tree nuts',
  'milk',
  'soy',
  'wheat',
  'gluten',
  'eggs',
  'sesame',
  'mustard',
  'sulphites',
];

const COMMON_PREFERENCES = [
  'Vegetarian',
  'Vegan',
  'Gluten-free',
  'Dairy-free',
  'Nut-free',
  'No palm oil',
];

export function ProfileView({
  user,
  profile,
  onProfileSaved,
  onThemeChange,
  isOnboarding = false,
  onCompleteOnboarding,
}: ProfileViewProps) {
  const [allergens, setAllergens] = useState(profile.allergens);
  const [sensitivities, setSensitivities] = useState(profile.sensitivities);
  const [avoidedIngredients, setAvoidedIngredients] = useState(profile.avoidedIngredients);
  const [dietaryPreferences, setDietaryPreferences] = useState(profile.dietaryPreferences);
  const [notes, setNotes] = useState(profile.notes);

  const [newAllergen, setNewAllergen] = useState('');
  const [newSensitivity, setNewSensitivity] = useState('');
  const [newAvoided, setNewAvoided] = useState('');
  const [newPreference, setNewPreference] = useState('');

  const [editingSection, setEditingSection] = useState<string | null>(
    isOnboarding ? 'all' : null,
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const isEditing = (sec: string) => editingSection === 'all' || editingSection === sec;

  const addAllergen = (raw: string) => {
    const val = raw.trim().toLowerCase();
    if (!val || allergens.some((a) => a.allergenName.toLowerCase() === val)) return;
    setAllergens([...allergens, { allergenName: val, severity: 'strict' }]);
    setNewAllergen('');
  };

  const addToList = (
    raw: string,
    list: string[],
    setter: (next: string[]) => void,
    clear: () => void,
  ) => {
    const val = raw.trim();
    if (!val || list.some((i) => i.toLowerCase() === val.toLowerCase())) return;
    setter([...list, val]);
    clear();
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const res = await authFetch('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({
          allergens,
          sensitivities,
          avoidedIngredients,
          dietaryPreferences,
          notes,
          onboardingComplete: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMessage(json.error || 'Could not save profile.');
        return;
      }
      onProfileSaved(json.profile);
      setEditingSection(null);
      setMessage('Dietary profile saved. All future product reports will use these restrictions.');
      onCompleteOnboarding?.();
    } catch {
      setMessage('Network error saving profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-12">
      <div>
        <p className="text-xs font-medium text-stone-500 dark:text-stone-400">
          Personal Dietary Intelligence · {user.email}
        </p>
        <h2 className="font-display text-3xl font-semibold text-stone-900 dark:text-stone-100">
          {isOnboarding ? 'Create Your Food Profile' : 'My Food Profile'}
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-stone-600 dark:text-stone-300">
          Every product scan is checked strictly against your own saved restrictions. Click the
          pen icon beside any section to add or remove items.
        </p>
      </div>

      {/* Dashboard atmosphere switcher */}
      <div className="glass-panel rounded-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-lg font-semibold text-stone-900 dark:text-stone-100">
              Dashboard Atmosphere
            </h3>
            <p className="text-xs text-stone-600 dark:text-stone-300">
              Your selected visual environment is saved to your account.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onThemeChange('floating_crumbs')}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                user.themePreference === 'floating_crumbs'
                  ? 'border-stone-900 bg-stone-900 text-stone-50 dark:border-stone-100 dark:bg-stone-100 dark:text-stone-900'
                  : 'border-stone-300 text-stone-700 hover:bg-stone-200/60 dark:border-stone-600 dark:text-stone-200'
              }`}
            >
              <Sun className="h-3.5 w-3.5" />
              Floating Crumbs
            </button>
            <button
              type="button"
              onClick={() => onThemeChange('starlit_gazing')}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                user.themePreference === 'starlit_gazing'
                  ? 'border-stone-100 bg-stone-100 text-stone-900'
                  : 'border-stone-300 text-stone-700 hover:bg-stone-200/60 dark:border-stone-600 dark:text-stone-200'
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              Starlit Gazing
            </button>
          </div>
        </div>
      </div>

      {/* Allergens */}
      <section className="glass-panel rounded-lg p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-lg font-semibold text-stone-900 dark:text-stone-100">
            Allergens
          </h3>
          <button
            type="button"
            onClick={() => setEditingSection(isEditing('allergens') ? null : 'allergens')}
            aria-label="Edit allergens"
            className="inline-flex items-center gap-1 rounded-md border border-stone-300 px-2.5 py-1 text-xs text-stone-700 hover:bg-stone-200/60 dark:border-stone-600 dark:text-stone-200"
          >
            <Pencil className="h-3.5 w-3.5" />
            {isEditing('allergens') ? 'Done' : 'Edit'}
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {allergens.length === 0 ? (
            <p className="text-xs text-stone-500 dark:text-stone-400">No allergens listed.</p>
          ) : (
            allergens.map((a) => (
              <span
                key={a.allergenName}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#a44822]/35 bg-[#f8e0d0]/70 px-2.5 py-1 text-xs font-medium text-[#6a280e] dark:border-[#d97745]/40 dark:bg-[#421e13]/70 dark:text-[#f7cfb8]"
              >
                {a.allergenName}
                {isEditing('allergens') && (
                  <button
                    type="button"
                    aria-label={`Remove ${a.allergenName}`}
                    onClick={() =>
                      setAllergens(allergens.filter((x) => x.allergenName !== a.allergenName))
                    }
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </span>
            ))
          )}
        </div>

        {isEditing('allergens') && (
          <div className="space-y-2 pt-2">
            <div className="flex gap-2">
              <input
                type="text"
                value={newAllergen}
                onChange={(e) => setNewAllergen(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addAllergen(newAllergen);
                  }
                }}
                placeholder="Add allergen (e.g. peanuts, milk, soy)"
                className="flex-1 rounded-md border border-stone-300 bg-white/90 px-3 py-1.5 text-xs text-stone-900 dark:border-stone-600 dark:bg-slate-900 dark:text-stone-100"
              />
              <button
                type="button"
                onClick={() => addAllergen(newAllergen)}
                className="inline-flex items-center gap-1 rounded-md bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-50 dark:bg-stone-100 dark:text-stone-900"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {COMMON_ALLERGENS.filter(
                (c) => !allergens.some((a) => a.allergenName.toLowerCase() === c),
              ).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => addAllergen(c)}
                  className="rounded border border-stone-300/70 px-2 py-0.5 text-[11px] text-stone-600 hover:bg-stone-200/70 dark:border-stone-600 dark:text-stone-300"
                >
                  + {c}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Sensitivities */}
      <section className="glass-panel rounded-lg p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-lg font-semibold text-stone-900 dark:text-stone-100">
            Food Sensitivities
          </h3>
          <button
            type="button"
            onClick={() =>
              setEditingSection(isEditing('sensitivities') ? null : 'sensitivities')
            }
            aria-label="Edit sensitivities"
            className="inline-flex items-center gap-1 rounded-md border border-stone-300 px-2.5 py-1 text-xs text-stone-700 hover:bg-stone-200/60 dark:border-stone-600 dark:text-stone-200"
          >
            <Pencil className="h-3.5 w-3.5" />
            {isEditing('sensitivities') ? 'Done' : 'Edit'}
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {sensitivities.length === 0 ? (
            <p className="text-xs text-stone-500 dark:text-stone-400">No sensitivities listed.</p>
          ) : (
            sensitivities.map((s) => (
              <span
                key={s}
                className="inline-flex items-center gap-1.5 rounded-md border border-stone-300 bg-white/70 px-2.5 py-1 text-xs text-stone-800 dark:border-stone-600 dark:bg-slate-800 dark:text-stone-100"
              >
                {s}
                {isEditing('sensitivities') && (
                  <button
                    type="button"
                    onClick={() => setSensitivities(sensitivities.filter((x) => x !== s))}
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </span>
            ))
          )}
        </div>
        {isEditing('sensitivities') && (
          <div className="flex gap-2 pt-1">
            <input
              type="text"
              value={newSensitivity}
              onChange={(e) => setNewSensitivity(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addToList(newSensitivity, sensitivities, setSensitivities, () =>
                    setNewSensitivity(''),
                  );
                }
              }}
              placeholder="e.g. lactose, sulphites, MSG"
              className="flex-1 rounded-md border border-stone-300 bg-white/90 px-3 py-1.5 text-xs text-stone-900 dark:border-stone-600 dark:bg-slate-900 dark:text-stone-100"
            />
            <button
              type="button"
              onClick={() =>
                addToList(newSensitivity, sensitivities, setSensitivities, () =>
                  setNewSensitivity(''),
                )
              }
              className="inline-flex items-center gap-1 rounded-md bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-50 dark:bg-stone-100 dark:text-stone-900"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>
        )}
      </section>

      {/* Avoided Ingredients */}
      <section className="glass-panel rounded-lg p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-lg font-semibold text-stone-900 dark:text-stone-100">
            Ingredients You Avoid
          </h3>
          <button
            type="button"
            onClick={() => setEditingSection(isEditing('avoided') ? null : 'avoided')}
            aria-label="Edit avoided ingredients"
            className="inline-flex items-center gap-1 rounded-md border border-stone-300 px-2.5 py-1 text-xs text-stone-700 hover:bg-stone-200/60 dark:border-stone-600 dark:text-stone-200"
          >
            <Pencil className="h-3.5 w-3.5" />
            {isEditing('avoided') ? 'Done' : 'Edit'}
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {avoidedIngredients.length === 0 ? (
            <p className="text-xs text-stone-500 dark:text-stone-400">
              No avoided ingredients listed.
            </p>
          ) : (
            avoidedIngredients.map((item) => (
              <span
                key={item}
                className="inline-flex items-center gap-1.5 rounded-md border border-stone-300 bg-white/70 px-2.5 py-1 text-xs text-stone-800 dark:border-stone-600 dark:bg-slate-800 dark:text-stone-100"
              >
                {item}
                {isEditing('avoided') && (
                  <button
                    type="button"
                    onClick={() =>
                      setAvoidedIngredients(avoidedIngredients.filter((x) => x !== item))
                    }
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </span>
            ))
          )}
        </div>
        {isEditing('avoided') && (
          <div className="flex gap-2 pt-1">
            <input
              type="text"
              value={newAvoided}
              onChange={(e) => setNewAvoided(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addToList(newAvoided, avoidedIngredients, setAvoidedIngredients, () =>
                    setNewAvoided(''),
                  );
                }
              }}
              placeholder="e.g. palm oil, maltodextrin, tartrazine"
              className="flex-1 rounded-md border border-stone-300 bg-white/90 px-3 py-1.5 text-xs text-stone-900 dark:border-stone-600 dark:bg-slate-900 dark:text-stone-100"
            />
            <button
              type="button"
              onClick={() =>
                addToList(newAvoided, avoidedIngredients, setAvoidedIngredients, () =>
                  setNewAvoided(''),
                )
              }
              className="inline-flex items-center gap-1 rounded-md bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-50 dark:bg-stone-100 dark:text-stone-900"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>
        )}
      </section>

      {/* Dietary Preferences */}
      <section className="glass-panel rounded-lg p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-lg font-semibold text-stone-900 dark:text-stone-100">
            Dietary Preferences
          </h3>
          <button
            type="button"
            onClick={() => setEditingSection(isEditing('preferences') ? null : 'preferences')}
            aria-label="Edit dietary preferences"
            className="inline-flex items-center gap-1 rounded-md border border-stone-300 px-2.5 py-1 text-xs text-stone-700 hover:bg-stone-200/60 dark:border-stone-600 dark:text-stone-200"
          >
            <Pencil className="h-3.5 w-3.5" />
            {isEditing('preferences') ? 'Done' : 'Edit'}
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {dietaryPreferences.length === 0 ? (
            <p className="text-xs text-stone-500 dark:text-stone-400">
              No preferences selected.
            </p>
          ) : (
            dietaryPreferences.map((pref) => (
              <span
                key={pref}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#2f6f51]/35 bg-[#e6f3ec]/75 px-2.5 py-1 text-xs text-[#1d4c35] dark:border-[#62b58b]/35 dark:bg-[#143023]/75 dark:text-[#98d8b7]"
              >
                {pref}
                {isEditing('preferences') && (
                  <button
                    type="button"
                    onClick={() =>
                      setDietaryPreferences(dietaryPreferences.filter((x) => x !== pref))
                    }
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </span>
            ))
          )}
        </div>
        {isEditing('preferences') && (
          <div className="space-y-2 pt-1">
            <div className="flex gap-2">
              <input
                type="text"
                value={newPreference}
                onChange={(e) => setNewPreference(e.target.value)}
                placeholder="Add preference"
                className="flex-1 rounded-md border border-stone-300 bg-white/90 px-3 py-1.5 text-xs text-stone-900 dark:border-stone-600 dark:bg-slate-900 dark:text-stone-100"
              />
              <button
                type="button"
                onClick={() =>
                  addToList(newPreference, dietaryPreferences, setDietaryPreferences, () =>
                    setNewPreference(''),
                  )
                }
                className="inline-flex items-center gap-1 rounded-md bg-stone-900 px-3 py-1.5 text-xs font-medium text-stone-50 dark:bg-stone-100 dark:text-stone-900"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {COMMON_PREFERENCES.filter((p) => !dietaryPreferences.includes(p)).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setDietaryPreferences([...dietaryPreferences, p])}
                  className="rounded border border-stone-300/70 px-2 py-0.5 text-[11px] text-stone-600 hover:bg-stone-200/70 dark:border-stone-600 dark:text-stone-300"
                >
                  + {p}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Notes */}
      <section className="glass-panel rounded-lg p-5 space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-lg font-semibold text-stone-900 dark:text-stone-100">
            Additional Notes
          </h3>
          <button
            type="button"
            onClick={() => setEditingSection(isEditing('notes') ? null : 'notes')}
            aria-label="Edit notes"
            className="inline-flex items-center gap-1 rounded-md border border-stone-300 px-2.5 py-1 text-xs text-stone-700 hover:bg-stone-200/60 dark:border-stone-600 dark:text-stone-200"
          >
            <Pencil className="h-3.5 w-3.5" />
            {isEditing('notes') ? 'Done' : 'Edit'}
          </button>
        </div>
        {isEditing('notes') ? (
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional context (e.g. household sensitivities or shopping priorities)"
            className="w-full rounded-md border border-stone-300 bg-white/90 px-3 py-2 text-xs text-stone-900 dark:border-stone-600 dark:bg-slate-900 dark:text-stone-100"
          />
        ) : (
          <p className="text-sm text-stone-600 dark:text-stone-300">
            {notes || 'No additional notes saved.'}
          </p>
        )}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        {message ? (
          <p className="text-xs font-medium text-[#1d4c35] dark:text-[#98d8b7]">{message}</p>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving}
          className="rounded-md bg-stone-900 px-5 py-2.5 text-xs font-medium text-stone-50 transition-colors hover:bg-stone-800 disabled:opacity-50 dark:bg-stone-100 dark:text-stone-900 dark:hover:bg-stone-200 whitespace-nowrap"
        >
          {saving ? 'Saving…' : isOnboarding ? 'Save Profile & Open Dashboard' : 'Save Changes'}
        </button>
      </div>
    </div>
  );
}
