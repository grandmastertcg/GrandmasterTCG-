export type CatalogueQuery = {
  game: string;
  name: string;
  setName: string;
  number: string;
  language?: string | null;
};

export type ProviderCard = {
  id: string | null;
  provider: string;
  cardId: string | null;
  sourceId: string | null;
  game: string;
  name: string;
  set_name: string;
  set_code: string;
  card_number: string;
  rarity: string | null;
  finish: string;
  edition: string;
  language: string | null;
  image_url: string | null;
};

export type CatalogueProvider = {
  id: string;
  games: readonly string[];
  search(query: CatalogueQuery): Promise<ProviderCard[]>;
};
