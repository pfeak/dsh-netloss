# dsh-netloss

[English](../../README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md) · [한국어](README.ko.md) · [Español](README.es.md) · **Français** · [Deutsch](README.de.md) · [Português (Brasil)](README.pt-BR.md) · [Русский](README.ru.md) · [Italiano](README.it.md)

Une pastille de perte de paquets en temps réel au-dessus de la zone de saisie de DeepSeek Harness.

dsh-netloss affiche la qualité actuelle de votre réseau juste au-dessus du champ de saisie du chat : le processus hôte sonde vos cibles avec le `ping` du système et la page affiche le taux de perte et le RTT moyen du lien le plus dégradé, actualisés toutes les quelques secondes. Cliquez sur la pastille pour modifier les cibles, l'intervalle d'échantillonnage et la fenêtre de calcul : les changements s'appliquent immédiatement et sont enregistrés dans `~/.dsh/dsh-netloss.json`.

## Fonctionnalités

- **Mesures en direct** — une sonde ICMP par cible toutes les 3 secondes par défaut, avec une fenêtre glissante de 20 échantillons.
- **Le lien le plus dégradé d'abord** — la pastille rapporte la perte la plus élevée parmi toutes les cibles ; un lien dégradé n'est jamais noyé dans une moyenne.
- **Détails au survol** — perte, latence, gigue et nombres de paquets reçus / envoyés par cible, plus un graphique en barres des derniers cycles.
- **Cliquez pour configurer** — cibles, intervalle d'échantillonnage et fenêtre, avec des préréglages pratiques ; les réglages sont enregistrés et restaurés au redémarrage.
- **Léger et autonome** — la partie hôte n'utilise que les modules intégrés de Node.js ; aucune télémétrie, aucune requête à des tiers.

## Aperçu

![Indicateur de perte de paquets en direct au-dessus de la zone de saisie](../../docs/images/en/pill.png)

![Au survol : perte, latence, gigue et sparkline par cible](../../docs/images/en/details.png)

![Carte de réglage de la perte de paquets : cibles, intervalle et fenêtre](../../docs/images/en/settings.png)

| Couleur | Signification |
| --- | --- |
| Vert | 0 % de perte |
| Orange | perte inférieure à 5 % |
| Rouge | perte de 5 % ou plus |

Survolez la pastille pour le détail par cible ; cliquez dessus pour ouvrir la carte de configuration. Tant que le premier échantillon n'est pas terminé, la pastille affiche `Loss …`.

## Installation

**dsh-market** — ouvrez *Plugins → Marketplace de plugins*, recherchez `dsh-netloss`, installez-le puis rechargez la fenêtre.

**CLI**

```sh
dsh plugin --profile <profile> add dsh-netloss
```

Redémarrez l'hôte (ou attendez son rechargement à chaud) après l'installation.

Prérequis : DeepSeek Harness ≥ `0.2.0-rc.1` et la commande `ping` du système. Windows, macOS et Linux sont pris en charge.

## Configuration

| Option | Description | Valeur par défaut / plage |
| --- | --- | --- |
| Cibles | Adresses IP ou noms d'hôte, un par ligne, jusqu'à 4 | `223.5.5.5`, `8.8.8.8` |
| Intervalle d'échantillonnage | Secondes entre deux cycles de sondage | 3 s ; 1–60 s |
| Fenêtre | Nombre de cycles récents utilisés pour le taux de perte | 20 ; 1–200 |

- Préréglages : Alibaba DNS (`223.5.5.5`), Chine + international (`223.5.5.5`, `8.8.8.8`) et la passerelle par défaut détectée par l'hôte.
- Les changements s'appliquent immédiatement. **Rétablir les valeurs par défaut** restaure la configuration intégrée.
- Fichier de configuration : `~/.dsh/dsh-netloss.json` (ou `$DSH_HOME/dsh-netloss.json`).

## Fonctionnement

- L'hôte appelle le `ping` du système (`-n 1 -w <timeout>` sous Windows, `-c 1 -W <seconds>` sous macOS et Linux) pour chaque cible. Une réponse est comptée lorsque le code de sortie vaut 0 et que la sortie contient un RTT `<nombre>ms`.
- Chaque cycle sonde toutes les cibles en parallèle avec un délai de réponse de 1,5 s. Une cible inaccessible peut allonger légèrement un cycle.
- Taux de perte = cycles sans réponse / cycles dans la fenêtre. Gigue = moyenne des valeurs absolues des écarts entre RTT successifs réussis.
- **ICMP uniquement.** Certains réseaux filtrent ou limitent l'ICMP vers les résolveurs publics — une cible comme `8.8.8.8` peut honnêtement afficher 100 % de perte alors qu'HTTPS fonctionne normalement. Ce chiffre mesure l'accessibilité ICMP, pas TCP. Gardez la passerelle ou un résolveur local parmi vos cibles comme référence.
- Routes HTTP : `GET /plugins/dsh-netloss/api/status` et `POST /plugins/dsh-netloss/api/config` (en-tête `x-dsh-netloss: 1` requis). Toutes deux sont servies sur la même origine par le serveur web de DSH.
- Rien ne quitte votre machine : le plugin ne fait que pinguer les adresses que vous configurez et écrire son propre fichier de configuration.

## Développement

```sh
node --check index.js && node --check client.js
```

| Fichier | Rôle |
| --- | --- |
| `index.js` | Partie hôte : échantillonneur et routes HTTP. |
| `client.js` | Partie navigateur : pastille et carte de configuration, enregistrées dans l'emplacement `conversation.composer.dock`. Les textes de l'interface suivent la langue de DSH (chinois / anglais, langue du navigateur en secours). |
| `cordis.patch.yml` | Patch du bundle qui insère le plugin dans le loader du profil. |
| `locale/*.json` | Titre et description du plugin affichés dans le gestionnaire de plugins. |
| `docs/DETAIL.md` | Notes de conception (chinois). |

## Licence

[MIT](../../LICENSE) © pfeak
