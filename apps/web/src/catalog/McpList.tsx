import {
  AuthSettingsWriteScope,
  mcpServerTransportSummary,
  suggestMcpServerName,
  type EnvironmentId,
} from "@t3tools/contracts";
import { writeAgentMcpServerOff } from "@t3tools/client-runtime/state/server";
import { isT3McpServer } from "@t3tools/shared/agentTools";
import { useAtomValue } from "@effect/atom-react";
import { Link } from "@tanstack/react-router";
import { T, useGT } from "gt-react";
import { PencilIcon, PlusIcon } from "lucide-react";
import type { ReactNode } from "react";

import { McpServerIcon } from "../components/McpServerIcon";
import { useMcpServerDialog } from "../components/settings/McpServerDialog";
import {
  formatAgentSourcesCompact,
  formatAgentSourcesDetail,
} from "../components/settings/toolsSettings.logic";
import { Button } from "../components/ui/button";
import { SharedTooltipTrigger } from "../components/ui/shared-tooltip";
import { Spinner } from "../components/ui/spinner";
import { foldText } from "../lib/foldText";
import { useEnvironmentQuery } from "../state/query";
import { serverEnvironment } from "../state/server";
import { useEnvironmentScope } from "../state/session";
import { useAtomCommand } from "../state/use-atom-command";
import { CatalogNotice, CatalogRow } from "./CatalogRow";

function Address({ children }: { children: string }) {
  return (
    <span className="block truncate font-mono text-xs/5 text-muted-foreground">{children}</span>
  );
}

function Section({
  title,
  note,
  action,
  children,
}: {
  title: string;
  note: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-end justify-between gap-3 px-3">
        <div className="min-w-0">
          <h2 className="text-sm font-medium">{title}</h2>
          <p className="text-xs text-muted-foreground">{note}</p>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

const LIST = "divide-y rounded-lg border bg-card";

/** The MCP servers T3 Code gives every agent, and those each agent loads from its own config. */
export function McpList({ environmentId, query }: { environmentId: EnvironmentId; query: string }) {
  const gt = useGT();
  const settings = useAtomValue(serverEnvironment.settingsValueAtom(environmentId));
  const canWrite = useEnvironmentScope(environmentId, AuthSettingsWriteScope);
  const updateSettings = useAtomCommand(serverEnvironment.updateSettings);
  const perServerUpdates = useAtomValue(
    serverEnvironment.configValueAtom(environmentId),
    (config) => config?.environment.capabilities.agentMcpServerUpdates === true,
  );
  const found = useEnvironmentQuery(
    serverEnvironment.agentMcpServers({ environmentId, input: {} }),
  );
  const icons = useEnvironmentQuery(serverEnvironment.mcpServerIcons({ environmentId, input: {} }));
  const configs = settings?.mcpServers ?? {};
  const names = new Set(Object.keys(configs));
  const servers = useMcpServerDialog({ environmentId, names });
  if (settings === null) {
    return (
      <CatalogNotice>
        <Spinner size="sm" tone="muted" />
      </CatalogNotice>
    );
  }

  const wanted = foldText(query.trim());
  const matches = (...texts: string[]) => foldText(texts.join(" ")).includes(wanted);
  const own = Object.entries(configs)
    .filter(([name, { transport }]) => matches(name, mcpServerTransportSummary(transport)))
    .toSorted(([a], [b]) => a.localeCompare(b));
  const listed = new Set(found.data?.servers.map((server) => server.name));
  const agentServers = (found.data?.servers ?? [])
    .map((server) => ({
      server,
      name: server.name,
      address: server.transport ? mcpServerTransportSummary(server.transport) : "",
    }))
    .filter(({ server, name, address }) =>
      matches(name, address, formatAgentSourcesCompact(server.sources)),
    )
    .toSorted((a, b) => a.name.localeCompare(b.name));
  // One turned off can come from a file T3 Code does not read, such as a plugin's.
  const unlisted = settings.disabledAgentMcpServers.filter(
    (name) => !listed.has(name) && !isT3McpServer(settings, name) && matches(name),
  );
  const switchAgentServer = (name: string, on: boolean) => {
    if (perServerUpdates) {
      void updateSettings({
        environmentId,
        input: { patch: { setAgentMcpServerOff: { name, off: !on } } },
      });
      return;
    }
    void writeAgentMcpServerOff(
      environmentId,
      settings.disabledAgentMcpServers,
      { server: name, off: !on },
      (disabledAgentMcpServers) =>
        updateSettings({ environmentId, input: { patch: { disabledAgentMcpServers } } }),
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <Section
        title={gt`From T3 Code`}
        note={<T>Every agent gets these.</T>}
        action={
          <Button size="sm" variant="outline" disabled={!canWrite} onClick={servers.add}>
            <PlusIcon aria-hidden />
            <T>Add server</T>
          </Button>
        }
      >
        {own.length === 0 ? (
          <CatalogNotice>
            {wanted === "" ? <T>No servers yet.</T> : <T>No server matches</T>}
          </CatalogNotice>
        ) : (
          <ul className={LIST}>
            {own.map(([name, config]) => (
              <CatalogRow
                key={name}
                icon={
                  <McpServerIcon
                    icon={icons.data?.icons[name]}
                    command={config.transport.type === "stdio"}
                  />
                }
                name={name}
                actions={
                  <Button
                    size="icon-sm"
                    variant="ghost-muted"
                    disabled={!canWrite}
                    aria-label={gt`Edit ${{ server: name }}`}
                    onClick={() => servers.edit(name, config)}
                  >
                    <PencilIcon aria-hidden />
                  </Button>
                }
                switchLabel={gt`MCP server ${{ name }}`}
                on={config.enabled}
                canSwitch={canWrite}
                onSwitch={(enabled) =>
                  void updateSettings({
                    environmentId,
                    input: { patch: { mcpServers: { [name]: { ...config, enabled } } } },
                  })
                }
              >
                <Address>{mcpServerTransportSummary(config.transport)}</Address>
              </CatalogRow>
            ))}
          </ul>
        )}
      </Section>
      <Section
        title={gt`From your agents`}
        note={
          <T>
            Turning one off here keeps it out of T3 Code's threads. The agent's own files stay as
            they are.
          </T>
        }
      >
        {found.data === null && unlisted.length === 0 ? (
          <CatalogNotice>{found.error ?? <Spinner size="sm" tone="muted" />}</CatalogNotice>
        ) : agentServers.length + unlisted.length === 0 ? (
          <CatalogNotice>
            {wanted === "" ? (
              <T>None of your agents has a server of its own.</T>
            ) : (
              <T>No server matches</T>
            )}
          </CatalogNotice>
        ) : (
          <ul className={LIST}>
            {agentServers.map(({ server, name, address }) => {
              // The list of servers turned off never reaches one T3 Code gives by the same name.
              const replaced = isT3McpServer(settings, name);
              const offInConfig = server.sources.every((source) => source.disabled === true);
              return (
                <CatalogRow
                  key={`${name}\n${server.sources.map(({ file, project }) => `${file}:${project ?? ""}`).join("\n")}`}
                  icon={
                    <McpServerIcon
                      icon={server.icon}
                      command={server.transport?.type === "stdio"}
                    />
                  }
                  name={name}
                  actions={
                    server.transport && !replaced ? (
                      <SharedTooltipTrigger
                        render={
                          <Button
                            size="icon-sm"
                            variant="ghost-muted"
                            disabled={!canWrite}
                            aria-label={gt`Give ${{ server: name }} to every agent`}
                            onClick={() =>
                              servers.importServer(server, suggestMcpServerName(name, names))
                            }
                          />
                        }
                        label={gt`Give it to every agent`}
                      >
                        <PlusIcon aria-hidden />
                      </SharedTooltipTrigger>
                    ) : undefined
                  }
                  switchLabel={gt`MCP server ${{ name }}`}
                  on={!offInConfig && !settings.disabledAgentMcpServers.includes(name)}
                  canSwitch={canWrite && !replaced && !offInConfig}
                  onSwitch={(on) => switchAgentServer(name, on)}
                >
                  {address === "" ? null : <Address>{address}</Address>}
                  <SharedTooltipTrigger
                    render={<span className="block truncate text-xs/5 text-muted-foreground" />}
                    label={formatAgentSourcesDetail(server.sources)}
                    className="whitespace-pre-line"
                    align="start"
                  >
                    {formatAgentSourcesCompact(server.sources)}
                    {replaced ? (
                      <T>. Switch it in the list above.</T>
                    ) : offInConfig ? (
                      <T>. Off in the agent's own file.</T>
                    ) : null}
                  </SharedTooltipTrigger>
                </CatalogRow>
              );
            })}
            {unlisted.map((name) => (
              <CatalogRow
                key={name}
                icon={<McpServerIcon icon={undefined} />}
                name={name}
                switchLabel={gt`MCP server ${{ name }}`}
                on={false}
                canSwitch={canWrite}
                onSwitch={(on) => switchAgentServer(name, on)}
              >
                {null}
              </CatalogRow>
            ))}
          </ul>
        )}
      </Section>
      <p className="px-3 text-xs text-muted-foreground">
        <T>
          Sign-ins and servers of a single project are in{" "}
          <Link to="/settings/tools" className="underline underline-offset-2 hover:text-foreground">
            Settings, Tools
          </Link>
          .
        </T>
      </p>
      {servers.dialog}
    </div>
  );
}
