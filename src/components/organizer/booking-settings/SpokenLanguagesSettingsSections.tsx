'use client';

import {
  effectiveSpokenLanguages,
  SPOKEN_LANGUAGE_CODES,
  spokenLanguageLabel,
} from '@/lib/spoken-languages';
import SpokenLanguagesSelect from '@/components/forms/SpokenLanguagesSelect';
import SectionTitle from '@/components/layout/SectionTitle';
import EditButton from '@/components/ui/EditButton';

export const SPOKEN_LANGUAGES_SECTION_KEY = 'spoken-languages';

const TEXT = {
  title: 'Gesproken talen',
  allLanguages: 'Alle talen',
  orgHelp:
    'De talen waaruit de hoofdboeker kiest bij het invullen van de gegevens. Leeg betekent alle talen.',
  tripHelp:
    'Voor deze reis een andere lijst gebruiken dan die van de organisatie. Leeg betekent: de lijst van de organisatie.',
  tripOrgList: 'Lijst van de organisatie',
  tripOverride: 'Aangepast voor deze reis',
  cancel: 'Annuleer',
  save: 'Opslaan',
  saving: 'Opslaan...',
  useOrgList: 'Lijst van de organisatie',
} as const;

function joinLabels(codes: readonly string[]): string {
  return codes.length === 0 ? TEXT.allLanguages : codes.map(spokenLanguageLabel).join(', ');
}

function asList(value: unknown): string[] {
  return Array.isArray(value) ? (value as string[]) : [];
}

interface FrameProps {
  testId: string;
  editing: boolean;
  saving: boolean;
  showEdit: boolean;
  help: string;
  onEdit: () => void;
  onCancel: () => void;
  onSave: () => void;
  children: React.ReactNode;
}

function SectionFrame(props: FrameProps) {
  const { testId, editing, saving, showEdit, help, onEdit, onCancel, onSave, children } = props;
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow" data-testid={testId}>
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <SectionTitle title={TEXT.title} />
          {!editing && showEdit && <EditButton onClick={onEdit} />}
        </div>
        {editing && (
          <div className="flex space-x-2">
            <button
              type="button"
              onClick={onCancel}
              className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-700 hover:bg-yellow-50"
            >
              {TEXT.cancel}
            </button>
            <button
              type="button"
              onClick={onSave}
              disabled={saving}
              className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 hover:bg-yellow-500 disabled:opacity-50"
            >
              {saving ? TEXT.saving : TEXT.save}
            </button>
          </div>
        )}
      </div>
      <p className="mb-3 text-sm text-gray-600">{help}</p>
      {children}
    </div>
  );
}

interface OrgSectionProps {
  settings: { spoken_languages?: string[] | null } | null;
  editFormData: { spoken_languages?: string[] | null };
  editingSection: string | null;
  saving: boolean;
  onEdit: (section: string) => void;
  onCancel: () => void;
  onSave: () => void;
  onInputChange: (field: 'spoken_languages', value: string[]) => void;
}

/** Organisation booking settings: the languages the booker may pick from. */
export function OrgSpokenLanguagesSection(props: OrgSectionProps) {
  const { settings, editFormData, editingSection, saving, onEdit, onCancel, onSave } = props;
  const editing = editingSection === SPOKEN_LANGUAGES_SECTION_KEY;
  return (
    <SectionFrame
      testId="org-spoken-languages-section"
      editing={editing}
      saving={saving}
      showEdit
      help={TEXT.orgHelp}
      onEdit={() => onEdit(SPOKEN_LANGUAGES_SECTION_KEY)}
      onCancel={onCancel}
      onSave={onSave}
    >
      {editing ? (
        <SpokenLanguagesSelect
          id="org-spoken-languages"
          options={SPOKEN_LANGUAGE_CODES}
          value={asList(editFormData.spoken_languages)}
          emptyLabel={TEXT.allLanguages}
          hideMain
          onChange={(list) => props.onInputChange('spoken_languages', list)}
        />
      ) : (
        <p className="font-bold text-gray-800" data-testid="org-spoken-languages-read">
          {joinLabels(asList(settings?.spoken_languages))}
        </p>
      )}
    </SectionFrame>
  );
}

interface TripSectionProps {
  tripSettings: Record<string, unknown> | undefined;
  orgSettings: Record<string, unknown> | undefined;
  editData: Record<string, unknown>;
  setEditData: (data: Record<string, unknown>) => void;
  editingSection: string | null;
  setEditingSection: (section: string | null) => void;
  saving: boolean;
  archived: boolean;
  onSave: () => void;
}

/** Trip booking settings: an override of the organisation's list. */
export function TripSpokenLanguagesSection(props: TripSectionProps) {
  const { tripSettings, orgSettings, editData, editingSection, saving, archived } = props;
  const editing = editingSection === SPOKEN_LANGUAGES_SECTION_KEY;
  const override = asList(tripSettings?.spoken_languages_override);
  const effective = effectiveSpokenLanguages(orgSettings?.spoken_languages, override);
  const startEdit = () => {
    props.setEditingSection(SPOKEN_LANGUAGES_SECTION_KEY);
    props.setEditData({ spoken_languages_override: override });
  };
  const stopEdit = () => {
    props.setEditingSection(null);
    props.setEditData({});
  };
  return (
    <SectionFrame
      testId="trip-spoken-languages-section"
      editing={editing}
      saving={saving}
      showEdit={!archived}
      help={TEXT.tripHelp}
      onEdit={startEdit}
      onCancel={stopEdit}
      onSave={props.onSave}
    >
      {editing ? (
        <SpokenLanguagesSelect
          id="trip-spoken-languages"
          options={SPOKEN_LANGUAGE_CODES}
          value={asList(editData.spoken_languages_override)}
          emptyLabel={TEXT.useOrgList}
          hideMain
          onChange={(list) => props.setEditData({ spoken_languages_override: list })}
        />
      ) : (
        <div data-testid="trip-spoken-languages-read">
          <p className="font-bold text-gray-800">{joinLabels(effective)}</p>
          <p className="text-sm text-gray-600">
            {override.length > 0 ? TEXT.tripOverride : TEXT.tripOrgList}
          </p>
        </div>
      )}
    </SectionFrame>
  );
}
