// The template editor's access to the shop's data (AGENTS.md, "Template editor in the Shopify
// admin"): Shopify's Admin GraphQL API through direct API access. App Bridge, loaded by the
// admin page, signs these requests for the shop owner, so there is no token and no server of
// our own. Only used in the admin page, never in the shop's storefront.
import { z } from 'zod';
import { checkSvg } from '../graphics/check';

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
    nodes: z.array(
      z.object({
        type: z.string(),
        name: z.string(),
        access: z.object({ storefront: z.string() }).nullish(),
        capabilities: z
          .object({ publishable: z.object({ enabled: z.boolean() }).nullish() })
          .nullish(),
      }),
    ),
  }),
});

interface Definition {
  type: string;
  /** Entries have an Active/Draft status: new ones start as Draft, which shops do not show. */
  publishable: boolean;
  /** The shop page (Liquid) can read the entries. */
  storefront: boolean;
}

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

/** The shop's definition with this name ("Bottle", "Label template", "Graphic"). */
async function definitionOf(name: string, fetchFn?: Fetch): Promise<Definition> {
  const data = definitionsSchema.parse(
    await adminQuery(
      `{ metaobjectDefinitions(first: 50) {
        nodes { type name access { storefront } capabilities { publishable { enabled } } }
      } }`,
      {},
      fetchFn,
    ),
  );
  const definition = data.metaobjectDefinitions.nodes.find(
    (node) => node.name.trim().toLowerCase() === name.toLowerCase(),
  );
  if (!definition) {
    throw new AdminApiError(`The shop has no metaobject definition named "${name}".`);
  }
  return {
    type: definition.type,
    publishable: definition.capabilities?.publishable?.enabled === true,
    storefront: (definition.access?.storefront ?? 'PUBLIC_READ') !== 'NONE',
  };
}

/** The metaobject type of the shop's definition with this name. */
async function definitionType(name: string, fetchFn?: Fetch): Promise<string> {
  return (await definitionOf(name, fetchFn)).type;
}

/** Makes an entry Active, so the shop shows it (for definitions with an Active/Draft status). */
export async function publishEntry(id: string, fetchFn?: Fetch): Promise<void> {
  mutationId(
    await adminQuery(
      UPDATE,
      { id, metaobject: { capabilities: { publishable: { status: 'ACTIVE' } } } },
      fetchFn,
    ),
    'metaobjectUpdate',
  );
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
  const definition = await definitionOf(TEMPLATE_DEFINITION_NAME, fetchFn);
  const type = definition.type;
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
  // New entries start as Draft, which the shop does not show.
  if (definition.publishable) await publishEntry(id, fetchFn);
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

/** The name the shop gives its graphics definition (see the Shopify app's README). */
const GRAPHIC_DEFINITION_NAME = 'Graphic';

/** A shop graphic (AGENTS.md, "Shop graphics"): a "Graphic" entry with its SVG file. */
export interface AdminShopGraphic {
  id: string;
  handle: string;
  name: string;
  /** The file on Shopify's CDN. */
  url: string;
  oneColour: boolean;
  /** Shown in the shop (Active); false for a Draft. */
  active: boolean;
}

/** The file is not a plain drawing (src/graphics/check.ts): nothing was sent. */
export class SvgRefusedError extends AdminApiError {
  constructor(readonly problems: string[]) {
    super(`The file is not a plain drawing: ${problems.join(', ')}.`);
  }
}

const graphicsSchema = z.object({
  metaobjects: z.object({
    nodes: z.array(
      z.object({
        id: z.string(),
        handle: z.string(),
        capabilities: z
          .object({ publishable: z.object({ status: z.string() }).nullish() })
          .nullish(),
        fields: z.array(
          z.object({
            key: z.string(),
            value: z.string().nullable(),
            reference: z
              .object({
                url: z.string().nullish(),
                image: z.object({ url: z.string() }).nullish(),
              })
              .nullish(),
          }),
        ),
      }),
    ),
  }),
});

/** The shop's "Graphic" entries that have a file. */
export async function listShopGraphics(fetchFn?: Fetch): Promise<AdminShopGraphic[]> {
  const type = await definitionType(GRAPHIC_DEFINITION_NAME, fetchFn);
  const data = graphicsSchema.parse(
    await adminQuery(
      `query Graphics($type: String!) {
        metaobjects(type: $type, first: 250) {
          nodes {
            id handle
            capabilities { publishable { status } }
            fields {
              key value
              reference { ... on GenericFile { url } ... on MediaImage { image { url } } }
            }
          }
        }
      }`,
      { type },
      fetchFn,
    ),
  );
  return data.metaobjects.nodes.flatMap((node): AdminShopGraphic[] => {
    const field = (key: string) => node.fields.find((each) => each.key === key);
    const reference = field('file')?.reference;
    const url = reference?.url ?? reference?.image?.url;
    if (!url) return [];
    return [
      {
        id: node.id,
        handle: node.handle,
        name: field('name')?.value ?? node.handle,
        url,
        oneColour: field('one_colour')?.value === 'true',
        active: node.capabilities?.publishable?.status !== 'DRAFT',
      },
    ];
  });
}

/** Whether the shop page can read the Graphic entries (the definition's storefront access). */
export async function shopSeesGraphics(fetchFn?: Fetch): Promise<boolean> {
  return (await definitionOf(GRAPHIC_DEFINITION_NAME, fetchFn)).storefront;
}

const userErrorsSchema = z.array(z.object({ message: z.string() }));

function throwUserErrors(errors: z.infer<typeof userErrorsSchema>): void {
  if (errors.length > 0) throw new AdminApiError(errors.map((error) => error.message).join(' '));
}

/** How long to wait between looks at a new file, and how often to look. */
const FILE_READY_WAIT_MS = 1000;
const FILE_READY_TRIES = 30;

/**
 * Uploads a graphic the shop owner chose (AGENTS.md, "Shop graphics"): checks it, then Shopify's
 * staged upload (the file goes to Shopify's upload target), the file in the shop's Files, and a
 * "Graphic" entry. What is uploaded is the checked drawing (without an XML header or comments).
 */
export async function uploadShopGraphic(
  graphic: { file: File; name: string; oneColour: boolean },
  {
    fetchFn = (url, init) => fetch(url, init),
    wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  }: { fetchFn?: Fetch; wait?: (ms: number) => Promise<void> } = {},
): Promise<AdminShopGraphic> {
  const checked = checkSvg(await graphic.file.text());
  if (!checked.ok) throw new SvgRefusedError(checked.problems);
  const filename = /^[\w.-]+\.svg$/i.test(graphic.file.name) ? graphic.file.name : 'graphic.svg';
  const content = new File([checked.svg], filename, { type: 'image/svg+xml' });

  // 1. Where to upload it.
  const staged = z
    .object({
      stagedUploadsCreate: z.object({
        stagedTargets: z.array(
          z.object({
            url: z.string(),
            resourceUrl: z.string(),
            parameters: z.array(z.object({ name: z.string(), value: z.string() })),
          }),
        ),
        userErrors: userErrorsSchema,
      }),
    })
    .parse(
      await adminQuery(
        `mutation Staged($input: [StagedUploadInput!]!) {
          stagedUploadsCreate(input: $input) {
            stagedTargets { url resourceUrl parameters { name value } }
            userErrors { field message }
          }
        }`,
        {
          input: [
            {
              filename,
              mimeType: 'image/svg+xml',
              resource: 'FILE',
              httpMethod: 'POST',
              fileSize: String(content.size),
            },
          ],
        },
        fetchFn,
      ),
    ).stagedUploadsCreate;
  throwUserErrors(staged.userErrors);
  const target = staged.stagedTargets[0];
  if (!target) throw new AdminApiError('Shopify gave no upload target.');

  // 2. The file to Shopify's upload target.
  const form = new FormData();
  for (const parameter of target.parameters) form.append(parameter.name, parameter.value);
  form.append('file', content, filename);
  let uploaded: Response;
  try {
    uploaded = await fetchFn(target.url, { method: 'POST', body: form });
  } catch (error) {
    throw new AdminApiError(
      `The upload to Shopify failed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (!uploaded.ok) {
    throw new AdminApiError(`The upload to Shopify failed (${String(uploaded.status)}).`);
  }

  // 3. The file in the shop's Files.
  const created = z
    .object({
      fileCreate: z.object({
        files: z.array(z.object({ id: z.string() })).nullable(),
        userErrors: userErrorsSchema,
      }),
    })
    .parse(
      await adminQuery(
        `mutation FileCreate($files: [FileCreateInput!]!) {
          fileCreate(files: $files) { files { id } userErrors { field message } }
        }`,
        {
          files: [{ originalSource: target.resourceUrl, contentType: 'FILE', alt: graphic.name }],
        },
        fetchFn,
      ),
    ).fileCreate;
  throwUserErrors(created.userErrors);
  const fileId = created.files?.[0]?.id;
  if (!fileId) throw new AdminApiError('Shopify created no file.');

  // 4. Shopify processes the file before it has its address.
  let url: string | null = null;
  for (let attempt = 0; attempt < FILE_READY_TRIES && !url; attempt++) {
    const file = z
      .object({
        node: z.object({ fileStatus: z.string().optional(), url: z.string().nullish() }).nullable(),
      })
      .parse(
        await adminQuery(
          `query File($id: ID!) { node(id: $id) { ... on GenericFile { fileStatus url } } }`,
          { id: fileId },
          fetchFn,
        ),
      ).node;
    if (file?.fileStatus === 'FAILED')
      throw new AdminApiError('Shopify could not process the file.');
    if (file?.fileStatus === 'READY' && file.url) url = file.url;
    else await wait(FILE_READY_WAIT_MS);
  }
  if (!url) throw new AdminApiError('Shopify did not finish the file in time. Try again later.');

  // 5. The Graphic entry, Active so the shop shows it.
  const definition = await definitionOf(GRAPHIC_DEFINITION_NAME, fetchFn);
  const type = definition.type;
  const entry = z
    .object({
      metaobjectCreate: z.object({
        metaobject: z.object({ id: z.string(), handle: z.string() }).nullable(),
        userErrors: userErrorsSchema,
      }),
    })
    .parse(
      await adminQuery(
        `mutation Create($metaobject: MetaobjectCreateInput!) {
          metaobjectCreate(metaobject: $metaobject) {
            metaobject { id handle }
            userErrors { message }
          }
        }`,
        {
          metaobject: {
            type,
            fields: [
              { key: 'name', value: graphic.name },
              { key: 'file', value: fileId },
              { key: 'one_colour', value: graphic.oneColour ? 'true' : 'false' },
            ],
          },
        },
        fetchFn,
      ),
    ).metaobjectCreate;
  throwUserErrors(entry.userErrors);
  if (!entry.metaobject) throw new AdminApiError('Shopify sent no result.');
  if (definition.publishable) await publishEntry(entry.metaobject.id, fetchFn);
  return {
    ...entry.metaobject,
    name: graphic.name,
    url,
    oneColour: graphic.oneColour,
    active: true,
  };
}
