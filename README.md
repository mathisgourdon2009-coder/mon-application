# Mon Application

Application personnelle web installable (PWA), hébergée sur GitHub Pages.

## Tester sur son ordinateur

Depuis le dossier du projet, démarrer un serveur accessible uniquement depuis
l’ordinateur :

```sh
python3 -m http.server --bind 127.0.0.1 4174
```

Ouvrir ensuite <http://127.0.0.1:4174/>. Pour arrêter le serveur, utiliser
`Ctrl+C` dans le terminal. Ne pas remplacer `127.0.0.1` par `0.0.0.0` : cela
pourrait rendre le serveur accessible depuis d’autres appareils du réseau.

La météo récupère des prévisions réelles auprès d’Open-Meteo et nécessite une
connexion Internet. Les modèles AROME et ARPEGE sont proposés via Open-Meteo ;
il ne s’agit pas d’un appel direct à l’API officielle de Météo-France. Le
calendrier, lui, conserve ses événements dans le stockage local du navigateur.
Les éléments ajoutés au calendrier peuvent être classés par couleur ; seuls les
éléments « Défi du jour » apparaissent sur l’accueil. Les défis réussis sont
mémorisés pour la journée, et l’accueil félicite la personne lorsque tous les
défis de cette journée sont terminés.

Le modèle météo sélectionné par défaut est `meteofrance_seamless` : Open-Meteo
enchaîne AROME (détail régional, courte échéance) et ARPEGE (prévisions à plus
grande échéance). Il est également possible de choisir « Meilleur modèle
Open-Meteo » ou un modèle séparé. Toutes ces données passent par Open-Meteo ;
aucune n’est récupérée par un appel direct à l’API officielle de Météo-France.
Le radar animé RainViewer concerne les précipitations observées récemment et
sa courte extrapolation quand elle est disponible. Les autres cartes sont des
prévisions Open-Meteo horaires sur sept jours, échantillonnées sur 49 points :
probabilité et quantité de précipitations, température et ressenti, nuages,
vent et rafales, humidité, point de rosée, pression, UV et neige. Elles ne
représentent pas des observations radar.

À la première ouverture de la page météo, le navigateur demande l’autorisation
de localisation. Si elle est accordée, la météo et la carte se centrent sur la
position, indiquée par un point rouge. Le bouton « Me localiser » permet de
réessayer. Sans autorisation, Cugnaux reste utilisé. Les coordonnées sont
transmises à Open-Meteo pour obtenir les prévisions, mais ne sont pas
enregistrées par l’application. La météo, le fond de carte et les images radar
nécessitent une connexion Internet.

## Mises à jour

Le site publié sur GitHub Pages utilise un service worker qui vérifie les
fichiers du site auprès du serveur et les met en cache pour les utilisations
suivantes. Après une publication, recharger l’application ou la relancer pour
récupérer la nouvelle version. La météo demande toujours une connexion
Internet, sauf si des données météo récentes sont déjà en cache dans le
navigateur.