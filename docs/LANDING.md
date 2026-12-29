# The landing page

Written before building it, so that every scene has a reason to be there.

The page is one short film about this year's theme, Jungle ki Aag: a petal lights a forest, and by the end you know where to go. Everything is drawn in one hand, Khovar: flat paint with comb lines cut into it, so the light behind shows through the animals. There are no photos, gradients behind text, or cards that fade in.

| Scene              | What it says                                                                       | How it moves                                                                                             |
| ------------------ | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| 1. The opening     | BIT Mesra presents. In spring the forest catches fire. The name of the fest        | A seven-second film: a petal falls, dawn comes, the camera pulls back from an elephant to the whole herd |
| 2. The wall        | What Bitotsav is, when, and the two things to do: see the events, get a night pass | The herd walks on. Petals, sal leaves and silk-cotton fluff come down                                    |
| 3. News            | Only when there is some                                                            | Nothing                                                                                                  |
| 4. The palash      | Why the theme has this name: in leaf, bare, then in flower on bare wood            | You are the projector: scrolling runs the film, both ways                                                |
| 5. Three days      | The fest opens as the flower does: bud, flower, blaze                              | The flowers open as they come into view                                                                  |
| 6. The main stage  | The events people travel for                                                       | Hover only                                                                                               |
| 7. After dark      | Day events need no pass. Night shows do, and who can get one                       | Stage lights turn with the scroll                                                                        |
| 8. Between events  | The games                                                                          | The peacock takes a few steps                                                                            |
| 9. Before you come | Who, how, what to bring                                                            | Nothing                                                                                                  |
| 10. End credits    | Who made it                                                                        | The tortoise, last as ever, arrives                                                                      |

## Rules

- The page is complete without the film. It is there underneath from the first frame, and the film is a separate file that other pages never load.
- The film plays once on a phone. Any tap, scroll or key ends it, there is a Skip button, and the wall has a button to watch it again.
- People who ask for less motion never see it. They get the same story as four still paintings.
- Nothing moves for longer than five seconds by itself without a pause button next to it. The palash only moves while you scroll.
- 30 frames a second is enough, and a cheap phone has to manage it. Everything that stands still is painted once and then only copied, in small steps, so that a tap is never kept waiting. A phone that still falls behind gets a softer picture, not a slower film.
- Only `transform`, `opacity` and `clip-path` are animated in CSS.

## Checked against our own habits

- A headline, a gradient and two buttons in the middle would be the usual opening. Ours is a drawing that walks, and the logo of the film lands exactly on the logo of the page.
- Sections that slide up as you scroll say nothing. Here the scroll drives one scene, once, and the rest of the page keeps still.
- Snow would be pretty and wrong. In a Jharkhand spring it is the silk-cotton trees that let go of white fluff, so that is what drifts past.
