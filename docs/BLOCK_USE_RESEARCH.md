# Block applications — research and editorial decisions

Researched 20 October 2026 for the continuous-3D landing page. These sources establish general applications of product families. They do not establish Norstar's product ratings, certification, mix design or suitability for a particular structure.

## Applications selected

| Featured product | Copy focus | Evidence and limits |
| --- | --- | --- |
| Concrete hollow block | Outside walls and internal rooms in homes, shops and other buildings | [CMHA: Design of Concrete Masonry Infill](https://www.masonryandhardscapes.org/resource/tek-14-23/) describes masonry within structural frames. [FAO: walls and concrete block construction](https://www.fao.org/4/s1250e/s1250e0i.htm) discusses wall types and stability. Width follows the building plans; no automatic assignment of 6-inch to partitions or 9-inch to load-bearing work. |
| Stone-dust hollow block | Building walls and compound boundaries | [Osuji and Egbon, Nigerian Journal of Technology, 2015](https://mail.nijotech.com/index.php/nijotech/article/download/965/814/1855) studies hollow blocks using granite quarry dust and sand, including building wall applications. Boundary use is a general masonry application inferred alongside the FAO wall guidance and the owner's existing boundary-wall application. It is not evidence that stone-dust blocks are inherently stronger, waterproof or suitable for retaining earth. No such claims added. |
| Lebanese hollow block | Partitions and infill; single- or double-leaf walling | The owner's explicit correction identifies these catalogue products as wall blocks, never roofing blocks. [ALMEE: Thermal Insulation Market in Lebanon (2011)](https://www.almeelebanon.com/files/publications/Thermal-Insulation-Market-in_-Lebanon-2011.pdf) describes reinforced-concrete frames filled with hollow blocks and single/double wall construction. CMHA's infill guidance supports the generic application. Research did not establish a universal product specification under the Nigerian trade name “Lebanese”; the exact catalogue identity relies on the owner's description. No insulation, fire or load rating claimed. |
| Hexagon paver | Walkways, courtyards and outdoor seating | [Belgard: Hexagon](https://www.belgard.com/product/hexagon/) lists patios and walkways and explicitly excludes vehicles for that particular product. [CMHA: Application Guide for Interlocking Concrete Pavements](https://www.masonryandhardscapes.org/resource/pav-tec-010/) explains the role of base, drainage and edge restraint. The website therefore describes pedestrian uses only; another manufacturer's dimensions or ratings do not transfer to Norstar. This is the sole interlocking example in the scroll section. |
| Square paver | Patio, garden path and seating area | [CMHA: Construction Guidelines for Segmental Concrete Paving Slabs and Planks in Pedestrian Applications](https://www.masonryandhardscapes.org/resource/pav-tec-025/) distinguishes slabs from small concrete pavers and describes pedestrian paving and square layouts. The square shape and split-face finish come from the owner's catalogue. No slip resistance, permeability or vehicle suitability inferred from the surface. |

The captions are illustrative uses, not exclusive roles: the three hollow-block families have overlapping wall applications. Structural design, foundations, reinforcement, block specification and installation remain project-specific.

## Standards relocation

All six existing standards titles and paragraphs are retained in `content/standards.ts` and rendered after the product range. Their existing draft status remains: moving this copy does not confirm Norstar's NIS conformance, accredited testing, mix or curing practice.

The floating-block section uses `content/block-uses.ts`: concrete, stone-dust, Lebanese, hexagon and square. It retains the existing renderer, camera, geometry, materials, handoff, lazy loading and scroll driver. The existing count-based driver now receives five entries; track height remains unchanged. The first concrete block still matches the story handoff.

The new standards section is HTML on the transparent page background, with the existing reveal observer and ambient mood. It adds no renderer, shader, asset download or animation loop.
