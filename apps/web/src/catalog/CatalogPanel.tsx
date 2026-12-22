import { pickableProjectGroups } from "@t3tools/client-runtime/state/project-grouping";
import type { EnvironmentId } from "@t3tools/contracts";
import { T, useGT } from "gt-react";
import { PlusIcon, SearchIcon } from "lucide-react";
import { useState } from "react";

import { useSettingsProjectGroups } from "../components/settings/useSettingsProjectGroups";
import { Button } from "../components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "../components/ui/input-group";
import { Toggle, ToggleGroup } from "../components/ui/toggle-group";
import { ProjectSelect } from "../tasks/ProjectSelect";
import { AddSkillDialog } from "./AddSkillDialog";
import { findCatalogProject } from "./catalogProject";
import { McpList } from "./McpList";
import { SkillList } from "./SkillList";

/** The skills and MCP servers of the thread's machine, beside the chat. */
export function CatalogPanel({ environmentId }: { environmentId: EnvironmentId }) {
  const gt = useGT();
  const groups = pickableProjectGroups(useSettingsProjectGroups()).filter((group) =>
    group.memberProjects.some((member) => member.environmentId === environmentId),
  );
  const [tab, setTab] = useState<"skills" | "mcp">("skills");
  const [query, setQuery] = useState("");
  const [projectKey, setProjectKey] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const project = findCatalogProject(groups, projectKey);
  const skillsEnvironmentId = project?.environmentId ?? environmentId;

  return (
    <div className="@container flex h-full min-h-0 flex-col bg-background">
      <div className="flex flex-col gap-2 border-b p-3">
        <div className="flex items-center justify-between gap-2">
          <ToggleGroup
            aria-label={gt`Show`}
            value={[tab]}
            onValueChange={([next]) => {
              if (next === "skills" || next === "mcp") setTab(next);
            }}
          >
            <Toggle value="skills">{gt`Skills`}</Toggle>
            <Toggle value="mcp">{gt`MCP servers`}</Toggle>
          </ToggleGroup>
          {tab === "skills" ? (
            <Button size="sm" variant="ghost" onClick={() => setAdding(true)}>
              <PlusIcon aria-hidden />
              <T>Add skill</T>
            </Button>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <InputGroup className="min-w-0 flex-1">
            <InputGroupAddon>
              <SearchIcon aria-hidden />
            </InputGroupAddon>
            <InputGroupInput
              type="search"
              aria-label={tab === "skills" ? gt`Search skills` : gt`Search MCP servers`}
              placeholder={tab === "skills" ? gt`Search skills` : gt`Search MCP servers`}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </InputGroup>
          {tab === "skills" ? (
            <div className="w-36 shrink-0">
              <ProjectSelect
                label={gt`Show the skills of`}
                groups={groups}
                projectKey={projectKey}
                noneLabel={gt`All projects`}
                onChange={setProjectKey}
              />
            </div>
          ) : null}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3 pb-8">
        {tab === "skills" ? (
          <SkillList
            key={`${skillsEnvironmentId}:${project?.id ?? ""}`}
            environmentId={skillsEnvironmentId}
            project={project}
            query={query}
          />
        ) : (
          <McpList environmentId={environmentId} query={query} />
        )}
      </div>
      {adding ? (
        <AddSkillDialog
          environmentId={environmentId}
          groups={groups}
          initialProjectKey={projectKey}
          onClose={() => setAdding(false)}
          onSaved={(savedIn) => {
            setAdding(false);
            setProjectKey(savedIn);
          }}
        />
      ) : null}
    </div>
  );
}
