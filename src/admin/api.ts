// The template editor's access to the shop's data (AGENTS.md, "Template editor in the Shopify
// admin"): Shopify's Admin GraphQL API through direct API access. App Bridge, loaded by the
// admin page, signs these requests for the shop owner, so there is no token and no server of
// our own. Only used in the admin page, never in the shop's storefront.
import { z } from 'zod';

/** Direct API access: App Bridge answers this URL inside the Shopify admin. */
export const ADMIN_GRAPHQL_URL = 'shopify:admin/api/graphql.json';

export class AdminApiError extends Error {}

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

const graphqlResponse = z.object({
  data: z.unknown().optional(),
  errors: z.array(z.object({ message: z.string() })).optional(),
});

/** Runs a query or mutation; throws AdminApiError with Shopify's message if it fails. */
export async function adminQuery<T>(
  query: string,
  variables: Record<string, unknown>,
  fetchFn: Fetch = (url, init) => fetch(url, init),
): Promise<T> {
  let response: Response;
  try {
    response = await fetchFn(ADMIN_GRAPHQL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables }),
    });
  } catch (error) {
    throw new AdminApiError(
      `The request to Shopify failed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  const parsed = graphqlResponse.safeParse(await response.json().catch(() => null));
  if (!parsed.success)
    throw new AdminApiError(`Shopify sent an unexpected answer (${String(response.status)}).`);
  const { data, errors } = parsed.data;
  if (errors && errors.length > 0) {
    throw new AdminApiError(errors.map((error) => error.message).join(' '));
  }
  if (data === undefined || data === null) throw new AdminApiError('Shopify sent no data.');
  return data as T;
}

/** The name the shop gives its bottle definition (see the Shopify app's README). */
const BOTTLE_DEFINITION_NAME = 'Bottle';

export interface AdminBottle {
  id: string;
  handle: string;
  name: string;
  /** The built-in bottle shape (field `shape`), as typed in the shop. */
  shape: string;
  /** From `label_width_mm` and `label_height_mm`, or null if either is missing. */
  labelSize: { widthMm: number; heightMm: number } | null;
  /** The linked label templates (field `templates`), in order. */
  templateIds: string[];
}

const definitionsSchema = z.object({
  metaobjectDefinitions: z.object({
    nodes: z.array(z.object({ type: z.string(), name: z.string() })),
  }),
});

const entriesSchema = z.object({
  metaobjects: z.object({
    nodes: z.array(
      z.object({
        id: z.string(),
        handle: z.string(),
        displayName: z.string(),
        fields: z.array(z.object({ key: z.string(), value: z.string().nullable() })),
      }),
    ),
  }),
});

/** The metaobject type of the shop's definition with this name ("Bottle", "Label template"). */
async function definitionType(name: string, fetchFn?: Fetch): Promise<string> {
  const data = definitionsSchema.parse(
    await adminQuery('{ metaobjectDefinitions(first: 50) { nodes { type name } } }', {}, fetchFn),
  );
  const definition = data.metaobjectDefinitions.nodes.find(
    (node) => node.name.trim().toLowerCase() === name.toLowerCase(),
  );
  if (!definition) {
    throw new AdminApiError(`The shop has no metaobject definition named "${name}".`);
  }
  return definition.type;
}

/** The shop's Bottle entries, with their shape and label size. */
export async function listBottles(fetchFn?: Fetch): Promise<AdminBottle[]> {
  const type = await definitionType(BOTTLE_DEFINITION_NAME, fetchFn);
  const data = entriesSchema.parse(
    await adminQuery(
      `query Bottles($type: String!) {
        metaobjects(type: $type, first: 100) {
          nodes { id handle displayName fields { key value } }
        }
      }`,
      { type },
      fetchFn,
    ),
  );
  return data.metaobjects.nodes.map((node) => {
    const field = (key: string) => node.fields.find((each) => each.key === key)?.value ?? null;
    const width = Number(field('label_width_mm'));
    const height = Number(field('label_height_mm'));
    return {
      id: node.id,
      handle: node.handle,
      name: node.displayName,
      shape: field('shape') ?? '',
      labelSize:
        field('label_width_mm') && field('label_height_mm') && width > 0 && height > 0
          ? { widthMm: width, heightMm: height }
          : null,
      templateIds: idList(field('templates')),
    };
  });
}

/** A list reference field's value: a JSON list of ids (empty if missing or broken). */
function idList(value: string | null): string[] {
  try {
    const parsed: unknown = JSON.parse(value ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

/** The name the shop gives its template definition (see the Shopify app's README). */
const TEMPLATE_DEFINITION_NAME = 'Label template';

/**
 * Shopify's limit for a JSON field of a new app is 128 KB (metafield limits); a little less, so
 * the field's own wrapping never pushes a design over it.
 */
export const MAX_TEMPLATE_BYTES = 128_000;

export class TemplateTooLargeError extends AdminApiError {
  constructor(readonly bytes: number) {
    super(
      `The template is ${String(bytes)} bytes; a template holds at most ${String(MAX_TEMPLATE_BYTES)}.`,
    );
  }
}

/** The size of a design as Shopify stores it (UTF-8 JSON). */
export function templateBytes(design: unknown): number {
  return new TextEncoder().encode(JSON.stringify(design)).length;
}

export interface AdminTemplate {
  id: string;
  handle: string;
  name: string;
  /** The design as stored (checked when opened in the editor). */
  design: unknown;
}

const templatesSchema = z.object({
  nodes: z.array(
    z
      .object({
        id: z.string(),
        handle: z.string(),
        fields: z.array(z.object({ key: z.string(), value: z.string().nullable() })),
      })
      .nullable(),
  ),
});

/** The templates with these ids, in this order; deleted ones are left out. */
export async function loadTemplates(
  ids: readonly string[],
  fetchFn?: Fetch,
): Promise<AdminTemplate[]> {
  if (ids.length === 0) return [];
  const data = templatesSchema.parse(
    await adminQuery(
      `query Templates($ids: [ID!]!) {
        nodes(ids: $ids) { ... on Metaobject { id handle fields { key value } } }
      }`,
      { ids },
      fetchFn,
    ),
  );
  return data.nodes.flatMap((node) => (node ? [toTemplate(node)] : []));
}

type TemplateNode = { id: string; handle: string; fields: { key: string; value: string | null }[] };

function toTemplate(node: TemplateNode): AdminTemplate {
  const field = (key: string) => node.fields.find((each) => each.key === key)?.value ?? null;
  return {
    id: node.id,
    handle: node.handle,
    name: field('name') ?? node.handle,
    design: parseJson(field('design')),
  };
}

/** All the shop's Label template entries (for adding one to a bottle), by name. */
export async function listAllTemplates(fetchFn?: Fetch): Promise<AdminTemplate[]> {
  const type = await definitionType(TEMPLATE_DEFINITION_NAME, fetchFn);
  const data = z
    .object({
      metaobjects: z.object({
        nodes: z.array(
          z.object({
            id: z.string(),
            handle: z.string(),
            fields: z.array(z.object({ key: z.string(), value: z.string().nullable() })),
          }),
        ),
      }),
    })
    .parse(
      await adminQuery(
        `query AllTemplates($type: String!) {
          metaobjects(type: $type, first: 250) { nodes { id handle fields { key value } } }
        }`,
        { type },
        fetchFn,
      ),
    );
  return data.metaobjects.nodes.map(toTemplate).sort((a, b) => a.name.localeCompare(b.name));
}

const mutationSchema = z.object({
  metaobject: z.object({ id: z.string() }).nullable(),
  userErrors: z.array(z.object({ message: z.string() })),
});

/** The changed metaobject's id; Shopify's own errors (userErrors) become AdminApiError. */
function mutationId(data: unknown, name: 'metaobjectCreate' | 'metaobjectUpdate'): string {
  const parsed = z.object({ [name]: mutationSchema }).safeParse(data);
  const result = parsed.success ? parsed.data[name] : undefined;
  if (!result) throw new AdminApiError('Shopify sent no result.');
  if (result.userErrors.length > 0) {
    throw new AdminApiError(result.userErrors.map((error) => error.message).join(' '));
  }
  if (!result.metaobject) throw new AdminApiError('Shopify sent no result.');
  return result.metaobject.id;
}

function templateFields(name: string, design: unknown) {
  const bytes = templateBytes(design);
  if (bytes > MAX_TEMPLATE_BYTES) throw new TemplateTooLargeError(bytes);
  return [
    { key: 'name', value: name },
    { key: 'design', value: JSON.stringify(design) },
  ];
}

const UPDATE = `mutation Update($id: ID!, $metaobject: MetaobjectUpdateInput!) {
  metaobjectUpdate(id: $id, metaobject: $metaobject) { metaobject { id } userErrors { message } }
}`;

/** Saves a template's name and design. */
export async function saveTemplate(
  id: string,
  name: string,
  design: unknown,
  fetchFn?: Fetch,
): Promise<void> {
  const fields = templateFields(name, design);
  mutationId(await adminQuery(UPDATE, { id, metaobject: { fields } }, fetchFn), 'metaobjectUpdate');
}

/** Sets which templates a bottle offers, in this order (unlinking never deletes a template). */
export async function setBottleTemplates(
  bottleId: string,
  templateIds: readonly string[],
  fetchFn?: Fetch,
): Promise<void> {
  const fields = [{ key: 'templates', value: JSON.stringify(templateIds) }];
  mutationId(
    await adminQuery(UPDATE, { id: bottleId, metaobject: { fields } }, fetchFn),
    'metaobjectUpdate',
  );
}

/** Creates a template and links it to the bottle, after the ones it has. Returns its id. */
export async function createTemplate(
  bottle: Pick<AdminBottle, 'id' | 'templateIds'>,
  name: string,
  design: unknown,
  fetchFn?: Fetch,
): Promise<string> {
  const fields = templateFields(name, design);
  const type = await definitionType(TEMPLATE_DEFINITION_NAME, fetchFn);
  const id = mutationId(
    await adminQuery(
      `mutation Create($metaobject: MetaobjectCreateInput!) {
        metaobjectCreate(metaobject: $metaobject) { metaobject { id } userErrors { message } }
      }`,
      { metaobject: { type, fields } },
      fetchFn,
    ),
    'metaobjectCreate',
  );
  await setBottleTemplates(bottle.id, [...bottle.templateIds, id], fetchFn);
  return id;
}

/** JSON text to a value; null if missing or broken (the editor then says the design is broken). */
function parseJson(text: string | null): unknown {
  try {
    return JSON.parse(text ?? 'null') as unknown;
  } catch {
    return null;
  }
}
