# Apartment registration in the building

`apps/web/src/data/apartment-placement.ts` is the common coordinate registration for the exterior and apartment views. It preserves the existing apartment dimensions and all reported room areas. It does not stretch the plan to fill the building footprint.

The apartment occupies the **top floor**. The building has five levels including the ground floor, so the top floor has index 4. Dividing the 15.50 m eaves height into five equal storeys puts the finished floor at **12.40 m** and the ceiling at **15.10 m**. The remaining 0.40 m up to the eaves belongs to the roof assembly. There is no dwelling above the apartment.

The marked openings place the apartment toward the northwest end of the long courtyard elevation. The model uses a longitudinal offset of 5.50 m from that corner. The offset, storey heights and exact window positions remain estimates.

The living room, kitchen and balcony are placed on the courtyard side, facing **210.79° true azimuth (southwest)**. The bedroom windows face the opposite side, **30.79° (northeast)**. This is an inferred registration that supersedes interpreting the apartment drawing's axes as independently verified compass bearings. The apartment's local +X follows the building to the southeast; local +Z points out into the courtyard. The site's axes remain true east / up / true south. The rotation is a Three.js Y yaw of approximately −0.5374 radians, with translation only and unit scale.

The apartment's south wall exterior is aligned to the courtyard facade. The bedroom wall's outer face lies roughly half a meter inside the opposite building elevation along the main span. Neither the plan lengths nor the mapped building depth are measured to apartment precision. The context mass therefore has a full cross-depth void across the apartment's longitudinal band at its storey. This prevents an invented opaque strip behind the bedroom windows from falsely blocking all direct light. It is a visualization assumption, not a claim about a hidden corridor, balcony or room.

`apartmentToSite` and `siteToApartment` convert positions. `apartmentDirectionToSite` and `siteDirectionToApartment` rotate vectors without applying the floor or site translation. Thus a true-north solar direction can be rendered in either scene without changing the astronomical result. `splitTargetBuildingFootprint` returns the before / apartment band / after polygons in site coordinates, enabling the lower floors, roof and flanking volumes to retain their shadows while leaving the apartment void.

Tests cover invertibility, metric scale, Three.js yaw convention, top-floor placement, facade directions, room and wall containment, balcony projection, full-depth aperture and footprint area conservation. Actual solar access remains conditional on this approximate registration, estimated window dimensions, source building heights and the modeled surroundings.
