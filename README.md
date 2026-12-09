# برلماننا · Barlamanna

<div dir="rtl" lang="ar">

**سجلّ مفتوح وموثّق لنواب مجلس النواب المغربي.**

من هم نواب دائرتك؟ إلى أي حزب وفريق ولجنة ينتمون؟ ما المهام التي يتولّونها؟
كل معلومة هنا مؤرّخة ولها مصدر يمكن التحقق منه. البيانات مفتوحة: يمكن لأي شخص قراءتها وإعادة استعمالها واقتراح تصحيحها.

- **وقائع فقط، بلا أحكام:** لا تقييم ولا ترتيب للنواب.
- **مصدر لكل معلومة:** لا تُقبل أي معلومة بلا مصدر.
- **التاريخ محفوظ:** حين تتغيّر مهمة، تُغلق القديمة وتُفتح جديدة.

للمساهمة: [CONTRIBUTING.md](CONTRIBUTING.md) · المصادر المقبولة: [SOURCES.md](SOURCES.md)

</div>

---

**Registre ouvert et sourcé des députés de la Chambre des représentants du Maroc.**

Qui sont les élus de ta circonscription ? À quel parti, groupe et commission appartiennent-ils ? Quels rôles occupent-ils ? Chaque fait est daté et porte une source vérifiable. Les données sont ouvertes : tout le monde peut les lire, les réutiliser et proposer une correction.

> **État :** Registre actif couvrant **4 législatures (9e à 12e, 2011–2031)**, 1 133 députés uniques dédupliqués, circonscriptions locales, régionales et nationale, partis, groupes parlementaires, commissions permanentes, portraits officiels et vacances de sièges.

## Principes

1. **Une source pour chaque fait.** Pas de source, pas de donnée.
2. **Des faits, jamais un jugement.** Ni note, ni classement, ni adjectif. Le même traitement pour tous les partis.
3. **L'histoire se garde.** Un rôle qui change ne s'efface pas : on ferme l'ancien mandat et on en ouvre un nouveau.
4. **Données ouvertes.** Sans compte, sans clé, sans limite.
5. **Petit et tenable.** Le périmètre grandit seulement quand le cœur est complet et à jour.

## Utiliser les données

Les fichiers sont publiés à chaque validation sur GitHub Pages :

| Fichier | Contenu |
| --- | --- |
| `/v1/current/deputies.json` | Députés en fonction : parti, groupe, circonscription, rôles en cours |
| `/v1/terms.json` | Liste des législatures avec nombre de députés et mandats actifs |
| `/v1/terms/{id}/deputies.json` | Tous les députés d'une législature donnée (`term_9` … `term_12`) |
| `/v1/terms/{id}/deputies.csv` | Export tableur (UTF-8 BOM) d'une législature donnée |
| `/v1/insights/party-switches.json` | Changements de parti entre législatures (flux Sankey et fiches) |
| `/v1/insights/tenure.json` | Renouvellement, ancienneté, parité et sièges par parti (2011–2031) |
| `/v1/insights/constituencies.json` | Historique multi-législatures par circonscription |
| `/v1/changes.json` | Fil chronologique inverse des vacances, remplacements et nominations |
| `/v1/changes.xml` | Flux RSS 2.0 des changements institutionnels |
| `/v1/areas.json` | Régions, provinces, circonscriptions, correspondance province → circonscription |
| `/v1/persons/{id}.json` | Une fiche avec tout son historique |
| `/v1/all.json` | Tout le registre (format [Popolo](https://www.popoloproject.com/)) |
| `/v1/all.csv` | Les députés en fonction, pour un tableur |
| `/v1/meta.json` | Version, `schema_version`, date de génération, nombre d'entrées |

Chaque version est aussi attachée à une [release](https://github.com/barlamanna/barlamanna/releases) datée.

**Stabilité :** dans `/v1/`, on ne fait qu'ajouter des champs facultatifs. Ignorez les champs que vous ne connaissez pas. Un changement cassant passera par `/v2/`, publié en parallèle pendant au moins 6 mois.

## Le modèle de données

| Dossier | Contenu |
| --- | --- |
| `data/persons/` | Un fichier par député (`per_0001.json`) |
| `data/memberships/` | Les mandats datés de chaque député : siège, parti, groupe, commissions, rôles |
| `data/organizations/` | Chambre, partis, groupes, commissions, bureau |
| `data/areas/` | Un fichier par région : provinces, arrondissements, circonscriptions |
| `data/terms.json` | Les législatures |
| `schema/` | Le JSON Schema de chaque type de fichier |

Les identifiants (`per_0001`, `org_chamber`, `area_…`, `term_12`) sont stables : une fois publiés, ils ne changent jamais.

## Développement

```bash
npm install
npm run validate   # schémas + cohérence entre fichiers
npm test
npm run build      # génère dist/
```

## Licences

- **Données** (`data/`, fichiers publiés) : [Open Database License 1.0](LICENSE-DATA). Citez « Barlamanna » et republiez sous la même licence toute base de données dérivée.
- **Code** (`scripts/`, `schema/`) : [MIT](LICENSE-CODE).
- **Photos** : non hébergées ; chaque fiche donne le lien, la source et la licence de la photo.
