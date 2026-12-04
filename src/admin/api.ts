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

/** The metaobject type of the shop's "Bottle" definition. */
async function bottleType(fetchFn?: Fetch): Promise<string> {
  const data = definitionsSchema.parse(
    await adminQuery('{ metaobjectDefinitions(first: 50) { nodes { type name } } }', {}, fetchFn),
  );
  const definition = data.metaobjectDefinitions.nodes.find(
    (node) => node.name.trim().toLowerCase() === BOTTLE_DEFINITION_NAME.toLowerCase(),
  );
  if (!definition) {
    throw new AdminApiError(
      `The shop has no metaobject definition named "${BOTTLE_DEFINITION_NAME}".`,
    );
  }
  return definition.type;
}

/** The shop's Bottle entries, with their shape and label size. */
export async function listBottles(fetchFn?: Fetch): Promise<AdminBottle[]> {
  const type = await bottleType(fetchFn);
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
    };
  });
}
