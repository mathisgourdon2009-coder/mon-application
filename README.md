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
connexion Internet. Les modèles Météo-France, ECMWF, ICON et GFS sont utilisés
dans une synthèse ; il ne s’agit pas d’un appel direct à l’API officielle de
Météo-France. Le
calendrier, lui, conserve ses événements dans le stockage local du navigateur.
Les éléments ajoutés au calendrier peuvent être classés par couleur ; seuls les
éléments « Défi du jour » apparaissent sur l’accueil. Les défis réussis sont
mémorisés séparément pour chaque journée. Un événement peut couvrir plusieurs
jours en renseignant ses dates de début et de fin. L’accueil félicite la
personne lorsque tous les défis prévus pour la journée sont terminés, sans
afficher à l’avance ceux du lendemain.

L’application présente un modèle unique : une synthèse pondérée calculée à
partir de `meteofrance_seamless` (AROME puis ARPEGE), `ecmwf_ifs025`,
`icon_seamless` et `ncep_gfs_seamless`. Météo-France et ICON ont plus de poids à
moins de 48 heures ; ECMWF et GFS pèsent davantage ensuite. Les températures,
précipitations et autres valeurs numériques sont combinées par moyenne
pondérée ; le code météo utilise le résultat le plus représenté selon ces
poids. Ces poids sont un choix de l’application, pas une calibration
statistique validée ; la synthèse ne garantit donc pas d’être toujours plus
exacte que chaque modèle pris séparément. Tout est fourni par Open-Meteo, pas
par l’API officielle de Météo-France.
Le radar animé RainViewer couvre la zone visible de la carte, que l'on peut
déplacer librement. Il concerne les précipitations observées récemment ; le
sélecteur règle la limite de son extrapolation à 15 minutes, 30 minutes ou
1 heure, si RainViewer fournit des images jusqu'à cette échéance. Le radar
reste visible en zoomant, mais son niveau de détail maximal dépend des images
sources. Les autres cartes sont des prévisions Open-Meteo horaires sur sept
jours, calculées sur 9×9 à 13×13 zones selon le zoom pour couvrir la partie
visible de la carte. Elles utilisent automatiquement la même synthèse de
modèles, sans choix de source à refaire :
probabilité et quantité de précipitations, température et ressenti, nuages,
vent et rafales, humidité, point de rosée, pression, UV et neige. Elles ne
représentent pas des observations radar.

La liste de la carte comprend aussi des prévisions marines Open‑Meteo sur sept
jours : hauteur, période et direction des vagues, houle, vagues de vent,
température de surface de la mer et courants. Ces données ne sont disponibles
qu'en mer ; les zones terrestres sans mesure restent vides et un message
invite à déplacer la carte vers l'océan. En déplaçant la carte, l'application
recharge les données autour de sa nouvelle zone. Les données marines sont
fournies par l'API Marine d'Open‑Meteo, pas par Météo‑France.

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