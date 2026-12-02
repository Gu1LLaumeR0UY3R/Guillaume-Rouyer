-- La grande forêt : un arbre par case, planté par les visiteurs. Aucune donnée personnelle dans les arbres (position, essence, date).
CREATE TABLE forest_trees (
  x INTEGER NOT NULL,
  y INTEGER NOT NULL,
  k INTEGER NOT NULL,                -- essence (0 à 4)
  at INTEGER NOT NULL,
  PRIMARY KEY (x, y)
);
CREATE INDEX idx_forest_trees_at ON forest_trees (at);

-- Limite de plantation : une empreinte par jour (impossible à relier d'un jour à l'autre), supprimée après 3 jours.
CREATE TABLE forest_rate (
  day TEXT NOT NULL,
  h TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (day, h)
);
