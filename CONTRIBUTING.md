# Contribuer · المساهمة

<div dir="rtl" lang="ar">

**شكراً لمساهمتك!** هناك طريقتان:

1. **بلّغ عن تغيير** (لا يتطلب أي معرفة تقنية): افتح [تذكرة جديدة](https://github.com/barlamanna/barlamanna/issues/new/choose) واختر «بلّغ عن تغيير»، مع رابط المصدر.
2. **اقترح تعديلاً** (Pull Request) على ملفات `data/`.

القواعد: مصدر لكل معلومة، وقائع فقط بلا أحكام، لا حذف لأي معرّف منشور.
يراجع المشرف كل تغيير قبل دمجه، في أجل أقصاه 7 أيام.

</div>

---

Deux façons de contribuer :

1. **Signaler un changement**, sans compétence technique : ouvrez une [issue](https://github.com/barlamanna/barlamanna/issues/new/choose) « Signaler un changement » avec le lien de la source.
2. **Proposer une modification** : une pull request sur les fichiers de `data/`.

Un mainteneur relit chaque changement avant de le fusionner. Délai de réponse visé : 7 jours. Une demande sans source reçoit une réponse et reste ouverte 30 jours avant d'être fermée.

## Les règles

1. **Une source par fait.** Chaque ajout ou modification a une entrée dans `sources` : `url`, `accessed` (date de consultation), `title` si possible. Sources acceptées : [SOURCES.md](SOURCES.md).
2. **Des faits, jamais un jugement.** Pas d'adjectif, pas d'appréciation, aucun texte libre sur un élu.
3. **On ferme, on n'efface pas.** Quand un rôle change, on renseigne `end_date` (dernier jour, inclus) et `end_reason` sur le mandat existant, puis on ajoute un nouveau mandat.
4. **Les identifiants sont définitifs.** On ne supprime ni ne renomme jamais un `id` publié. Un nouveau député prend le numéro libre suivant (`per_0396`…).
5. **Conflit d'intérêts.** Si vous êtes lié(e) à un élu ou à un parti, dites-le dans la pull request. Votre contribution reste bienvenue si elle est sourcée.

## Exemples

**Un député prend la présidence d'une commission** — ajouter dans `data/memberships/per_XXXX.json` :

```json
{
  "person_id": "per_XXXX",
  "organization_id": "org_committee_finances",
  "role": "chair",
  "start_date": "AAAA-MM-JJ",
  "end_date": null,
  "sources": [{ "url": "https://…", "title": "…", "accessed": "AAAA-MM-JJ" }]
}
```

**Il quitte cette présidence** — sur ce même mandat : `"end_date": "AAAA-MM-JJ"` et `"end_reason": "mid_term_renewal"` (ou `resignation`, `government_appointment`…).

**Un député est remplacé** — fermer son siège (`end_date`, `end_reason`, `replaced_by`), créer la fiche du remplaçant et son siège dans la même circonscription.

## Les contrôles automatiques

Chaque pull request vérifie :

- chaque fichier respecte son schéma (`schema/`) ;
- les références existent (personne, organisation, zone, législature) ;
- les dates sont cohérentes ;
- jamais plus d'élus que de sièges, ni dans une circonscription, ni à la Chambre ;
- un seul titulaire à la fois pour un rôle unique (président de la Chambre, président de commission) ;
- un seul parti et un seul groupe à la fois par député ;
- aucun identifiant publié n'a disparu ;
- les liens des sources répondent (à titre indicatif : certains sites officiels refusent les robots).

En local :

```bash
npm install
npm run validate
npm test
```

## Code de conduite

Ce projet suit le [code de conduite](CODE_OF_CONDUCT.md). Soyez courtois, restez factuel.
