# The landing page

Written before building it, so that every scene has a reason to be there.

The page is one short film about this year's theme, Jungle ki Aag: a petal lights a forest, and by the end you know where to go. Everything is drawn in one hand, Khovar: flat paint with comb lines cut into it, so the light behind shows through the animals. There are no photos, gradients behind text, or cards that fade in.

| Scene               | What it says                                                                                            | How it moves                                                                                             |
| ------------------- | ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| 1. The opening      | BIT Mesra presents. In spring the forest catches fire. The name of the fest                             | A seven-second film: a petal falls, dawn comes, the camera pulls back from an elephant to the whole herd |
| 2. The wall         | What Bitotsav is, when, and the two things to do: see the events, get a night pass                      | The herd walks on. Petals, sal leaves and silk-cotton fluff come down                                    |
| 3. News             | Only when there is some                                                                                 | Nothing                                                                                                  |
| 4. The palash       | Why the theme has this name: in leaf, bare, then in flower on bare wood                                 | You are the projector: scrolling runs the film, both ways                                                |
| 5. Three days       | The fest opens as the flower does: bud, flower, blaze                                                   | The flowers open as they come into view                                                                  |
| 6. One day          | What is on at each hour of each day, headline events first. The comb under the sky shows how busy it is | You drag the sun. The light, the herd and the list follow, and at dusk the moon comes up                 |
| 7. The stage        | Night falls over the arena                                                                              | Stage lights turn with the scroll                                                                        |
| 8. Past artists     | Who has stood on that stage, and that the next name is still open                                       | The names pass through one stage light as you scroll, and each is combed when the light falls on it      |
| 9. The night pass   | Day events need no pass. Night shows do, and who can get one                                            | Nothing                                                                                                  |
| 10. The dhol        | A dhol battle is a thing you do here                                                                    | You hit it. It sounds, and three animals dance on it                                                     |
| 11. Between events  | The other games                                                                                         | The peacock takes a few steps                                                                            |
| 12. Your animal     | Everyone here is an animal                                                                              | You type a name, and its animal is combed onto the wall                                                  |
| 13. Before you come | Who, how, what to bring                                                                                 | Nothing                                                                                                  |
| 14. Hear first      | Turn on alerts, until the dates are out and after                                                       | The forest comes into flower as you reach it                                                             |
| 15. End credits     | Who made it                                                                                             | The tortoise, last as ever, arrives                                                                      |

## Rules

- The page is complete without the film. It is there underneath from the first frame, and the film is a separate file that other pages never load.
- The film plays once on a phone. Any tap, scroll or key ends it, there is a Skip button, and the wall has a button to watch it again.
- The film has music, and browsers allow sound only after a tap. So the title waits up to four seconds for one. A tap in that time starts the film with sound. Without it the film starts in silence. Where the browser allows sound at once, or the sound is switched off, nothing waits.
- Things you do on the page can be heard, and felt on phones that can buzz. The switch in the header turns both off for good.
- People who ask for less motion never see it. They get the same story as four still paintings.
- Nothing moves for longer than five seconds by itself without a pause button next to it. The palash only moves while you scroll, and the day only while you drag.
- 30 frames a second is enough, and a cheap phone has to manage it. Everything that stands still is painted once and then only copied, in small steps, so that a tap is never kept waiting. A phone that still falls behind gets a softer picture, not a slower film.
- Only `transform`, `opacity` and `clip-path` are animated in CSS.

## Checked against our own habits

- A headline, a gradient and two buttons in the middle would be the usual opening. Ours is a drawing that walks, and the logo of the film lands exactly on the logo of the page.
- Sections that slide up as you scroll say nothing. Here the scroll drives the palash and the light on the artists. In every other section the visitor does something, and the page answers.
- Snow would be pretty and wrong. In a Jharkhand spring it is the silk-cotton trees that let go of white fluff, so that is what drifts past.

## Where the past artists come from

The list is in `apps/web/src/lib/pastArtists.ts`. A year goes in only with a source. When the next headliner is announced, add a line at the top.

| Year | Artist                                                             | Source                                                                                                                                                                                                                                                        |
| ---- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026 | Armaan Malik                                                       | The fest’s Facebook page, in [this copy](https://www.findglocal.com/IN/Ranchi/261071960628096/Bitotsav). One source only                                                                                                                                      |
| 2025 | Meet Bros, Khushboo Grewal                                         | [Prabhat Khabar](https://www.prabhatkhabar.com/state/jharkhand/ranchi/singer-khushboo-grewal-and-meet-brothers-in-ranchi)                                                                                                                                     |
| 2024 | Monali Thakur                                                      | The fest’s website of that year, and [student reviews](https://www.shiksha.com/university/birla-institute-of-technology-mesra-ranchi-24087/reviews-4)                                                                                                         |
| 2019 | Shalmali Kholgade, Naalayak, Moongphali                            | [Posts by BIT Mesra](https://x.com/BIT_Mesra). [The fest](https://twitter.com/bitotsav) had also announced Sachin–Jigar, and we could not confirm that they played                                                                                            |
| 2017 | Sunidhi Chauhan                                                    | [Jharkhand State News](https://jharkhandstatenews.com/article/top-stories/2217/bitotsav-pro-nite-sunidhi-chauhan)                                                                                                                                             |
| 2016 | Mohit Chauhan                                                      | [Know a Fest](https://www.knowafest.com/explore/events/2016/03/0717-bitotsav-16-cultural-fest-birla-institute-technology-mesra-ranchi)                                                                                                                        |
| 2015 | Salim–Sulaiman                                                     | [Know a Fest](https://www.knowafest.com/explore/events/2015/02/1832-bitotsav-15-cultural-festival-birla-institute-technology-mesra-ranchi) and [the website of 2015](http://eccentricdz.github.io/Bitotsav-2015/). Both also name the artists of 2012 to 2014 |
| 2014 | Farhan Akhtar, Siddharth Mahadevan, Advaita, Underground Authority | As for 2015                                                                                                                                                                                                                                                   |
| 2013 | Kailash Kher and Kailasa                                           | As for 2015                                                                                                                                                                                                                                                   |
| 2012 | Jal                                                                | As for 2015                                                                                                                                                                                                                                                   |

Nobody could be confirmed for 2018 and for 2020 to 2023, so the page says that some years are missing.
