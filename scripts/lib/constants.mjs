/**
 * Version du format publié dans dist/v1/. Dans /v1/ on ne fait qu'ajouter :
 * un nouveau champ facultatif augmente le chiffre du milieu (1.1.0),
 * une correction de documentation le dernier (1.0.1). Tout changement
 * cassant (renommer, supprimer, couper un champ) passe par /v2/.
 */
export const SCHEMA_VERSION = '1.2.0';

export const API_PREFIX = 'v1';

export const REPOSITORY_URL = 'https://github.com/barlamanna/barlamanna';

export const DATA_LICENSE = 'ODbL-1.0';

/** Rôles qu'une seule personne peut tenir à la fois dans une organisation. */
export const UNIQUE_ROLES = new Set(['president', 'chair']);

/** Date de fin utilisée pour un mandat en cours dans les comparaisons. */
export const OPEN_END = '9999-12-31';

export const CONSTITUENCY_TYPES = new Set([
  'constituency_local',
  'constituency_regional',
  'constituency_national',
]);

/** Ce qu'une circonscription locale peut couvrir (en entier, ou en partie avec part_of). */
export const PROVINCE_TYPES = new Set(['province', 'prefecture']);
