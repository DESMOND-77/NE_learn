# NE_learn

Application pédagogique francophone en bêta pour comprendre et pratiquer les réseaux et les télécommunications. Les parcours sont consultables librement : les prérequis sont indiqués, sans verrouiller les modules avancés.

## Démarrage

Node.js 22.12 ou plus récent (Node 22 récent recommandé), npm et un navigateur récent sont nécessaires. Python 3 est également requis pour le TP et le test automatisé de l’inventaire. Depuis la racine :

```bash
npm ci
cp .env.example .env  # facultatif pour les valeurs par défaut
npm run dev
```

Ouvrir l'interface sur <http://localhost:5173>. L'API écoute sur le port 3001 et Vite transmet les requêtes `/api`. La base SQLite locale est créée sous `data/`, ignoré par Git. `node:sqlite` peut afficher un avertissement expérimental selon la version de Node.

Pour construire et démarrer le serveur unique :

```bash
npm run build
NODE_ENV=production npm start
```

Ouvrir <http://localhost:3001>. Consulter [le guide de déploiement](docs/deploiement.md) avant toute exposition publique.

## Fonctionnalités livrées

- 19 cours et 65 leçons, 19 quiz (143 questions), 12 TP guidés et des parcours à quatre niveaux. Le programme est plus large que les contenus actuellement publiés.
- Progression personnelle, tableau de bord et badges ; quiz utilisables sans compte, mais sans enregistrement.
- Calculateurs IPv4/CIDR, VLSM, numération et télécoms, budgets optiques et radio, capacité et disponibilité, visualisations AM/FM/QAM/OFDM, pile MPLS et exercice de subnetting avec raisonnement.
- TP avec topologie descriptive, checklist, validation et fichiers texte téléchargeables. Packet Tracer, GNS3 et les autres logiciels restent **externes** : aucun simulateur réseau tiers n'est exécuté dans le navigateur.
- Glossaire, références documentaires, projets et assistant local fondé sur des fiches et calculs déterministes. Cet assistant n'est pas une IA générative et indique les sujets qu'il ne sait pas traiter.
- Comptes étudiants, enseignants et administrateurs ; gestion du profil, changement de mot de passe, export JSON et suppression du compte.
- Groupes pédagogiques : invitations à partager en privé, affectation de cours, TP ou quiz, suivi limité aux ressources du groupe ; administration des rôles.
- Interface adaptée au mobile, thèmes clair et sombre.

Les parcours ingénieur, certains sujets télécoms et laboratoires avancés, ainsi que des fonctions LMS et les garanties d’exploitation, restent à développer : voir [la feuille de route](docs/roadmap.md). Les contenus pédagogiques sont originaux ; les références externes sont attribuées dans les cours et le catalogue.

## Premier administrateur et confidentialité

Crée d’abord un compte par l’interface, puis, sur la machine hébergeant la base et avec le même `DB_PATH` que l’application :

```bash
DB_PATH=data/ne-learn.sqlite npm run admin:promote -- adresse@example.org
```

Le script lit l’environnement du shell et ne charge pas `.env` automatiquement. L’administrateur peut ensuite attribuer les rôles depuis l’interface. Le responsable d’un groupe voit le nom, l’e-mail et le nombre de ressources affectées terminées par chaque membre, pas les scores détaillés. Le code d’invitation est affiché une seule fois et peut être renouvelé. La suppression d’un compte responsable supprime ses groupes ; celle du dernier administrateur est bloquée. Les sauvegardes restent soumises à la politique de rétention de l’instance.

L’application ne propose pas encore de vérification d’e-mail, de récupération de mot de passe par e-mail ni de MFA. Une revue indépendante, une infrastructure et des procédures d’exploitation sont nécessaires avant une mise en production ; voir le [guide de déploiement](docs/deploiement.md).

## Vérifications

```bash
npm run lint:content
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm audit
```

Les tests navigateur démarrent les serveurs automatiquement si nécessaire. Ils créent des comptes de test dans la base utilisée : employer une base dédiée pour une recette sur serveur partagé. Les autres tests API utilisent SQLite en mémoire. Voir [architecture et API](docs/architecture.md), [contenus](content/README.md) et [déploiement](docs/deploiement.md).
