import { AuthSettingsWriteScope, type EnvironmentId } from "@t3tools/contracts";
import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import { isSkillDisabled } from "@t3tools/shared/agentTools";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";
import { useAtomValue } from "@effect/atom-react";
import { part, plural, T, useGT, useMessages } from "gt-react";
import { FolderPlusIcon, ListTreeIcon, RefreshCwIcon } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Button } from "../components/ui/button";
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "../components/ui/select";
import { SharedTooltipTrigger } from "../components/ui/shared-tooltip";
import { Spinner } from "../components/ui/spinner";
import { useNewThreadHandler } from "../hooks/useHandleNewThread";
import { useScratchProject } from "../hooks/useScratchProject";
import { foldText } from "../lib/foldText";
import { useEnvironmentQuery } from "../state/query";
import { serverEnvironment } from "../state/server";
import { useEnvironmentScope } from "../state/session";
import { useAtomCommand } from "../state/use-atom-command";
import { formatRelativeTimeLabel } from "../timestampFormat";
import { CatalogNotice } from "./CatalogRow";
import { rescanSkills, skillsQuery, switchSkill, type CatalogProject } from "./catalogWrites";
import {
  parseSkillFacts,
  parseSuggestedGroups,
  SKILL_FACTS_FILE,
  SUGGESTED_GROUPS_FILE,
} from "./skillFacts";
import { SkillGroupDialog, type SkillGroupEditor } from "./SkillGroupDialog";
import { AuthorHeader, SkillGroupHeader, SkillMenu } from "./SkillGroupMenus";
import {
  arrangeSkills,
  findSkillGroup,
  SKILL_FILTERS,
  SKILL_SORTS,
  SKILL_VIEWS,
  skillSections,
  useSkillGroupsStore,
  type SkillFilter,
  type SkillGroup,
} from "./skillGroupsStore";
import {
  authorSections,
  callersToWrite,
  hasLabel,
  labelSkill,
  skillLabels,
  skillMatches,
  skillsToUpdate,
  type LabeledSkill,
} from "./skillLabels";
import { SkillRow } from "./SkillRow";
import { skillCallersPrompt, updateSkillsPrompt } from "./skillSource";
import { SkillTagsDialog } from "./SkillTagsDialog";
import { useSkillTagsStore } from "./skillTagsStore";
import { useSkillUsage } from "./skillUsage";
import { useScratchFile } from "./useScratchFile";

function ViewSelect<V extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: V;
  options: ReadonlyArray<{ readonly value: V; readonly label: string }>;
  onChange: (value: V) => void;
}) {
  return (
    <Select
      value={value}
      onValueChange={(next) => {
        const chosen = options.find((option) => option.value === next);
        if (chosen) onChange(chosen.value);
      }}
    >
      <SelectTrigger size="xs" aria-label={label} className="w-auto min-w-0">
        <SelectValue>{options.find((option) => option.value === value)?.label}</SelectValue>
      </SelectTrigger>
      <SelectPopup>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectPopup>
    </Select>
  );
}

function SkillBanner({ text, children }: { text: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 rounded-lg border bg-card py-1.5 pr-1.5 pl-3 text-xs">
      <span className="min-w-0 flex-1">{text}</span>
      {children}
    </div>
  );
}

const NEEDS_USAGE: readonly string[] = ["most", "recent", "used", "unused"];
const NEEDS_FACTS: readonly string[] = ["updates", "agents", "me"];
const ANY_LABEL = "";

/** The skills agents find on this machine, or in one project, each with its switch. */
export function SkillList({
  environmentId,
  project,
  query,
}: {
  environmentId: EnvironmentId;
  /** Without one, the switches count for every project. */
  project: CatalogProject | null;
  query: string;
}) {
  const gt = useGT();
  const m = useMessages();
  const projectId = project?.id ?? null;
  const settings = useAtomValue(serverEnvironment.settingsValueAtom(environmentId));
  const canWrite = useEnvironmentScope(environmentId, AuthSettingsWriteScope);
  const updateSettings = useAtomCommand(serverEnvironment.updateSettings);
  const handleNewThread = useNewThreadHandler();
  const { openScratchProject } = useScratchProject();
  const [scanning, setScanning] = useState(false);
  const [filter, setFilter] = useState<SkillFilter>("all");
  const [label, setLabel] = useState(ANY_LABEL);
  const [foldedAuthors, setFoldedAuthors] = useState<ReadonlySet<string>>(new Set());
  const [editor, setEditor] = useState<SkillGroupEditor | null>(null);
  const [tagging, setTagging] = useState<LabeledSkill | null>(null);
  const groups = useSkillGroupsStore((state) => state.groups);
  const view = useSkillGroupsStore((state) => state.view);
  const setView = useSkillGroupsStore((state) => state.setView);
  const sort = useSkillGroupsStore((state) => state.sort);
  const setSort = useSkillGroupsStore((state) => state.setSort);
  const takenSuggestion = useSkillGroupsStore((state) => state.suggestion);
  const takeSuggestion = useSkillGroupsStore((state) => state.takeSuggestion);
  const tags = useSkillTagsStore((state) => state.tags);
  const authors = useSkillTagsStore((state) => state.authors);
  const callers = useSkillTagsStore((state) => state.callers);
  const clearCallers = useSkillTagsStore((state) => state.clearCallers);
  const { usage, refresh: refreshUsage } = useSkillUsage(environmentId);
  const factsFile = useScratchFile(environmentId, SKILL_FACTS_FILE);
  const suggestionFile = useScratchFile(environmentId, SUGGESTED_GROUPS_FILE);
  const tools = useEnvironmentQuery(skillsQuery(environmentId, projectId));
  const rescan = async () => {
    setScanning(true);
    refreshUsage();
    factsFile.refresh();
    suggestionFile.refresh();
    await rescanSkills(environmentId, project);
    setScanning(false);
  };
  const askAgent = async (prompt: string) => {
    const scratch = await openScratchProject(environmentId);
    if (scratch === null) return;
    await handleNewThread(scopeProjectRef(scratch.environmentId, scratch.id), { prompt });
  };

  if (tools.data === null || settings === null) {
    return (
      <CatalogNotice>
        {tools.error ?? (
          <span className="inline-flex items-center gap-2">
            <Spinner size="sm" tone="muted" />
            <T>Looking for skills</T>
          </span>
        )}
      </CatalogNotice>
    );
  }
  const facts = factsFile.contents === null ? null : parseSkillFacts(factsFile.contents);
  const checker = facts?.checker ?? null;
  const suggestion =
    suggestionFile.contents === null ? null : parseSuggestedGroups(suggestionFile.contents);
  const off = resolveProjectSettings(settings, projectId).settings.disabledSkills;
  const isOn = (skill: { readonly name: string }) => !isSkillDisabled(off, skill.name);
  const all = tools.data.skills.map((skill) =>
    labelSkill(skill, facts, { tags, authors, callers }),
  );
  const labels = [{ value: ANY_LABEL, label: gt`All authors and tags` }, ...skillLabels(all)];
  // The last skill with a tag can lose it.
  const chosenLabel = labels.some((option) => option.value === label) ? label : ANY_LABEL;
  const wanted = foldText(query.trim());
  const skills = arrangeSkills(
    all.filter(
      (skill) =>
        skillMatches(skill, wanted) && (chosenLabel === ANY_LABEL || hasLabel(skill, chosenLabel)),
    ),
    { usage, facts, sort, filter, isOn },
  );
  // While searching or filtering, a group without a match or a folded one would hide the answer.
  const narrowed = wanted !== "" || filter !== "all" || chosenLabel !== ANY_LABEL;
  const showGroups = view === "groups" && groups.length > 0;
  const available = <V extends string>(values: readonly V[], names: Record<V, string>) =>
    values
      .filter((value) => usage !== null || !NEEDS_USAGE.includes(value))
      .filter((value) => facts !== null || !NEEDS_FACTS.includes(value))
      .map((value) => ({ value, label: names[value] }));
  const sorts = available(SKILL_SORTS, {
    name: gt`By name`,
    most: gt`Most used`,
    recent: gt`Recently used`,
  });
  const filters = available(SKILL_FILTERS, {
    all: gt`All skills`,
    on: gt`Turned on`,
    off: gt`Turned off`,
    used: gt`Used`,
    unused: gt`Not used`,
    updates: gt`With a new version`,
    agents: gt`Agents can call`,
    me: gt`Only you call`,
  });
  const views = available(SKILL_VIEWS, {
    groups: gt`My groups`,
    authors: gt`By author`,
    list: gt`One list`,
  });
  const update = (listed: readonly LabeledSkill[]) =>
    void askAgent(updateSkillsPrompt(skillsToUpdate(listed), checker));

  const rows = (listed: readonly LabeledSkill[]) => (
    <ul className="divide-y rounded-lg border bg-card">
      {listed.map((skill) => (
        <SkillRow
          key={skill.name}
          skill={skill}
          environmentId={environmentId}
          usage={usage}
          groupName={showGroups ? undefined : findSkillGroup(groups, skill.name)?.name}
          actions={
            <SkillMenu
              skill={skill}
              onEditGroup={setEditor}
              onEditTags={() => setTagging(skill)}
              onUpdate={() => update([skill])}
            />
          }
          on={isOn(skill)}
          canSwitch={canWrite}
          onSwitch={(on) =>
            void switchSkill(
              { environmentId, projectId, name: skill.name, on },
              settings,
              (patch) => updateSettings({ environmentId, input: { patch } }),
            )
          }
          onPickLabel={setLabel}
        />
      ))}
    </ul>
  );
  const toggleAuthor = (author: string) => {
    const next = new Set(foldedAuthors);
    if (!next.delete(author)) next.add(author);
    setFoldedAuthors(next);
  };
  const noOwner = { group: null, author: null, title: null };
  const sections: ReadonlyArray<{
    readonly group: SkillGroup | null;
    readonly author: string | null;
    /** Heads the skills in no group, or by no known author. */
    readonly title: string | null;
    readonly expanded: boolean;
    readonly skills: readonly LabeledSkill[];
  }> = showGroups
    ? skillSections(skills, groups)
        .filter((section) => section.skills.length > 0 || (section.group !== null && !narrowed))
        .map(({ group, skills: listed }) => ({
          ...noOwner,
          group,
          title: group === null ? gt`No group` : null,
          expanded: group === null || narrowed || !group.collapsed,
          skills: listed,
        }))
    : view === "authors"
      ? authorSections(skills).map(({ author, skills: listed }) => ({
          ...noOwner,
          author,
          title: author === null ? gt`Author unknown` : null,
          expanded: author === null || narrowed || !foldedAuthors.has(author),
          skills: listed,
        }))
      : [{ ...noOwner, expanded: true, skills }];

  const offCount = all.filter((skill) => !isOn(skill)).length;
  const updateCount = skillsToUpdate(all).length;
  const toWrite = callersToWrite(all);
  const toWriteCount = toWrite.agents.length + toWrite.onlyUser.length;
  return (
    <section className="flex flex-col gap-2">
      <div className="flex h-7 items-center justify-between gap-2 px-3 text-xs text-muted-foreground tabular-nums">
        <span>
          {gt`${plural(
            { count: all.length },
            {
              one: part`${{ count: all.length }} skill, ${{ off: offCount }} off`,
              other: part`${{ count: all.length }} skills, ${{ off: offCount }} off`,
            },
          )}`}
        </span>
        <span className="ml-auto">
          {usage === null
            ? null
            : gt`Counted ${{ when: formatRelativeTimeLabel(usage.scannedAt, undefined, m) }}`}
        </span>
        <SharedTooltipTrigger
          render={
            <Button
              size="icon-xs"
              variant="ghost-muted"
              aria-label={gt`Look for new skills`}
              aria-busy={scanning}
              disabled={scanning}
              onClick={() => void rescan()}
            />
          }
          label={gt`Look for new skills`}
        >
          {scanning ? <Spinner size="sm" tone="muted" /> : <RefreshCwIcon aria-hidden />}
        </SharedTooltipTrigger>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 px-3">
        <ViewSelect label={gt`Split skills`} value={view} options={views} onChange={setView} />
        <ViewSelect
          label={gt`Sort skills`}
          value={sorts.some((option) => option.value === sort) ? sort : "name"}
          options={sorts}
          onChange={setSort}
        />
        <ViewSelect
          label={gt`Filter skills`}
          value={filters.some((option) => option.value === filter) ? filter : "all"}
          options={filters}
          onChange={setFilter}
        />
        {labels.length > 1 ? (
          <ViewSelect
            label={gt`Author or tag`}
            value={chosenLabel}
            options={labels}
            onChange={setLabel}
          />
        ) : null}
        <Button
          size="xs"
          variant="ghost"
          onClick={() => setEditor({ id: null, name: "", skills: [] })}
        >
          <FolderPlusIcon aria-hidden />
          <T>New group</T>
        </Button>
        {suggestion !== null && suggestion.id !== takenSuggestion ? (
          <Button size="xs" variant="secondary" onClick={() => takeSuggestion(suggestion)}>
            <ListTreeIcon aria-hidden />
            <T>Use the suggested groups</T>
          </Button>
        ) : null}
      </div>
      {toWriteCount > 0 ? (
        <SkillBanner
          text={gt`${plural(
            { count: toWriteCount },
            {
              one: part`${{ count: toWriteCount }} change in who calls skills, not written yet`,
              other: part`${{ count: toWriteCount }} changes in who calls skills, not written yet`,
            },
          )}`}
        >
          <Button size="xs" variant="ghost" onClick={clearCallers}>
            <T context="button, drops changes that were not applied">Discard</T>
          </Button>
          <Button
            size="xs"
            variant="secondary"
            onClick={() => void askAgent(skillCallersPrompt(toWrite, checker))}
          >
            <T>Apply in chat</T>
          </Button>
        </SkillBanner>
      ) : null}
      {updateCount > 0 && filter !== "updates" ? (
        <SkillBanner
          text={gt`${plural(
            { count: updateCount },
            {
              one: part`${{ count: updateCount }} skill has a new version`,
              other: part`${{ count: updateCount }} skills have a new version`,
            },
          )}`}
        >
          <Button
            size="xs"
            variant="secondary"
            onClick={() => {
              setFilter("updates");
              setView("authors");
            }}
          >
            <T>Show them</T>
          </Button>
        </SkillBanner>
      ) : null}
      {skills.length === 0 && (narrowed || !showGroups) ? (
        <CatalogNotice>
          {narrowed ? <T>No skill matches</T> : <T>Your agents have no skills yet.</T>}
        </CatalogNotice>
      ) : (
        sections.map(({ group, author, title, expanded, skills: listed }) => (
          <div key={group?.id ?? author ?? "none"} className="flex flex-col gap-1">
            {group !== null ? (
              <SkillGroupHeader
                group={group}
                count={listed.length}
                expanded={expanded}
                onEditGroup={setEditor}
              />
            ) : author !== null ? (
              <AuthorHeader
                author={author}
                count={listed.length}
                updates={skillsToUpdate(listed).length}
                expanded={expanded}
                onToggle={() => toggleAuthor(author)}
                onUpdate={() => update(listed)}
              />
            ) : title !== null ? (
              <h3 className="flex h-8 items-center gap-2 px-3 text-sm font-medium text-muted-foreground">
                {title}
                <span className="text-xs font-normal tabular-nums">{listed.length}</span>
              </h3>
            ) : null}
            {!expanded ? null : listed.length > 0 ? (
              rows(listed)
            ) : (
              <CatalogNotice>
                <T>No skills in this group yet</T>
              </CatalogNotice>
            )}
          </div>
        ))
      )}
      {editor !== null ? (
        <SkillGroupDialog
          editor={editor}
          names={all.map((skill) => skill.name)}
          onClose={() => setEditor(null)}
        />
      ) : null}
      {tagging !== null ? (
        <SkillTagsDialog
          name={tagging.name}
          knownAuthor={tagging.facts?.author}
          onClose={() => setTagging(null)}
        />
      ) : null}
    </section>
  );
}
