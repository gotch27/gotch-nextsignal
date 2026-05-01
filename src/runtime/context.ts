import type { DispatchOptions, NextSignalApp } from "../app.js";
import type { AnyProcessDefinition, ProcessContext } from "../process.js";

export type CreateContextOptions = Required<
  Pick<DispatchOptions, "correlationId" | "executionStack" | "runtime">
> &
  DispatchOptions;

export function createContext<TServices>(
  app: NextSignalApp<TServices>,
  process: AnyProcessDefinition,
  options: CreateContextOptions
): ProcessContext<TServices> {
  return {
    mediator: {
      dispatch: (childProcessName, childInput) =>
        app.dispatch(childProcessName, childInput, {
          correlationId: options.correlationId,
          callerProcessName: process.name,
          executionStack: options.executionStack,
          request: options.request,
          schedule: options.schedule,
          runtime: "foreground"
        })
    },
    logger: app.adapters.logger,
    config: app.config,
    services: app.services,
    auth: app.adapters.auth,
    validate: (schema, input) => app.adapters.validation.validate(schema, input),
    request: options.request,
    schedule: options.schedule,
    metadata: {
      processName: process.name,
      processKind: process.kind,
      correlationId: options.correlationId,
      callerProcessName: options.callerProcessName,
      executionStack: options.executionStack,
      runtime: options.runtime
    }
  };
}
