# A2 Course Design

Date: 2026-12-03. Status: **course spine approved 2026-12-02; the lesson maps of all seven units approved by the user 2026-12-03.** An approved map fixes what a unit teaches and in what order; building its lessons, photos and audio still needs the user's go-ahead and the open items under "Needs approval before building".

Audience: Spanish-speaking learners who finished A1 and A1+. English first; the German, Spanish, French, Italian and Portuguese courses adapt this map afterwards.

## Decisions behind this design (user, 2026-12-02)

- A2 follows up on the past tense and introduces the future tense.
- A2 Unit X revisits the theme of A1 and A1+ Unit X, one level up. Technology and work or study topics are folded into Units 3 and 7. Lessons are not tied to A1 lesson numbers; coverage decides how many each unit has.
- The future is taught as `going to` first, then `will / won't`, each on its own. Choosing between them waits for A2+.
- Spanish help stays the same as in A1+.
- A2+ X.Y will follow up A2 X.Y with the same number, the way A1+ follows A1.

## Sources

- [`../planning/coverage-benchmark-and-topic-map.md`](../planning/coverage-benchmark-and-topic-map.md): the A2 grammar row and the A2 column of the topic ladders (Oxford 3000, Cambridge A2 Key list, British Council/EAQUALS Core Inventory, Ventures, CASAS).
- [`../planning/coverage-benchmark-data/missing-oxford-a1-a2-after-a1plus.csv`](../planning/coverage-benchmark-data/missing-oxford-a1-a2-after-a1plus.csv): the Oxford A1 and A2 words still untaught after all of A1 and A1+ (1,130 words, measured 2026-12-03). A2's new words are drawn from it.
- Items the guardrails and gap-lesson plans left for a later course: irregular past with `was/were`, the future, `quarter past/to`, `also/again`, `say/know/think/ask/tell/learn`, technology, forms and appointments.

## A2 outcome

By the end of A2 a learner can:

- say where they were and what happened, with `was/were` and more than thirty common irregular past verbs;
- ask and answer past questions (`Where did you go?`, `Who was with you?`);
- talk about plans with `going to` and about what comes later with `will / won't`;
- compare with `more … than`, `the most`, `better/best`, `worse/worst` and `as … as`;
- say what is necessary or advisable with `have to` and `should`;
- handle everyday situations: a form and ID, a work schedule, messages, a restaurant, clothes shopping and returns, a hotel and an airport, a doctor's appointment, making plans with friends.

## What the learner already knows

Everything in A1 and A1+ (781 English word forms). The grammar A2 builds on: `be`, present simple and continuous, he/she `-s`, `do/does`, frequency words, regular past `-ed` with `did/didn't`, `yesterday` and `last week/month/year`, `-er than`, `more expensive`, `the -est`, `can`, `Could you…?`, `would like`, `want/need to`, `like + -ing`, `some/any`, `a lot of / a few / a little`, `How much / How many`, possessive `'s`, `there is/are`, numbers to 99 and ordinals to tenth.

## Lesson rules for A2

A2 keeps the A1+ lesson format and its measured values as starting values (they become the `a2` block of `content-standards.json` when the course is registered): Learn → Recognize → Listen → Speak → Use; 40–42 cards in a standard lesson; a review as the unit's penultimate lesson and a mission as its last; the established cast (Ana, Luis, Sofia, Diego) and their pets (Max, Luna, Rio, Coco).

- **New language.** 2–8 new items per lesson; at most 4 when the lesson adds a grammar step. One grammar step per lesson at most. Reviews and missions add none.
- **Learn holds only the lesson's new items.** New words are practised on known nouns, people and frames. No untaught word appears anywhere, wrong options included.
- **Irregular past forms are items.** Each one is declared in a lesson before any sentence uses it. After `did / didn't` the verb stays in its base form, so a base form that is new is declared too.
- **Tenses A2 may use:** present simple and continuous, past simple (regular and irregular, `was/were`), `going to` from 4.8, `will` from 6.4. A2 never asks the learner to choose between `going to` and `will`.
- **Kept for A2+ (not in A2):** past continuous, present perfect, the `will` versus `going to` contrast, first conditional, phrasal verbs as a topic, verb + `-ing` versus infinitive, reported speech with `that`, `used to`. Spelling and the alphabet stay out. Clock time gets one lesson (4.6).
- **Photo timeline.** Past Learn cards keep the yesterday / today / tomorrow timeline. From 4.8 the future has been taught, so tomorrow stops being faded and can be the bigger photo. The engine does not allow that yet (see "Needs approval before building").

Proposed (not yet approved):

- From A2 on, the regular `-ed` form of a known verb, and the `-er / -est` form of a known short adjective, may appear without being a declared item when there is no spelling change. Forms with a spelling change (`studied`, `stopped`, `bigger`) are still declared.

## Grammar order across the course

| Step | First lesson |
|---|---|
| `was / were` | 1.1 |
| `wasn't / weren't` | 1.2 |
| `Were you…?` and short answers | 1.3 |
| `Where were…? / Who was…?` | 1.4 |
| `was born` | 1.5 |
| `What … like?` | 1.7 |
| years | 1.8 |
| `ago` | 1.10 |
| irregular past forms (`had`, `went`) | 1.11 |
| `when` + past | 1.14 |
| `more … than` with long adjectives | 2.3 |
| `the most` | 2.4 |
| `better / best`, `worse / worst` | 2.5 |
| `as … as` | 2.6 |
| `too` + adjective, adjective + `enough` | 2.7 |
| `there was / were` | 2.9 |
| `Was there…? / Were there…?` | 2.10 |
| `something / anything / nothing` | 2.13 |
| `have to / has to` | 3.3 |
| `don't have to`, `Do I have to…?` | 3.4 |
| `had to` | 3.7 |
| `tell` + person | 3.10 |
| `I think` + sentence | 3.12 |
| `for` + length of time, `How long…?` | 3.15 |
| question word + `did` | 4.4 |
| `quarter past / to` | 4.6 |
| **`going to` + verb** | 4.8 |
| `not going to` | 4.9 |
| `Are you going to…?` | 4.10 |
| `What are you going to…?` | 4.11 |
| `in` + time for the future | 4.12 |
| `too much / too many` | 5.1 |
| `enough` + thing | 5.4 |
| **`will / 'll`** | 6.4 |
| `won't` | 6.5 |
| `Will…?` and short answers | 6.6 |
| `could / couldn't` for the past | 6.10 |
| `should / shouldn't` | 7.3 |
| `Should I…?` | 7.4 |
| `-ly` words | 7.11 |
| `go` + `-ing` activity | 7.12 |

## A2 Course Spine

Lesson format: `X.Y Title — new: items. Step: the one grammar step, or "words only". Examples: sentences.`

### Unit 1: People, Family and Life Stories

Status: lesson map approved by the user 2026-12-03 ("Approve Unit 1"). Revisits A1 and A1+ Unit 1 (people, family, habits).

Goal: Say where people were, what they were like and what happened in their lives.

Lessons:

1. 1.1 I was at home yesterday — new: `was`, `were`. Step: was / were as the past of am / is / are. Examples: *I was at home yesterday.* *Ana was at the park.* *We were at the restaurant.* *Ana is at home today.*
2. 1.2 Luis wasn't at work — new: `wasn't`, `weren't`. Step: the negative of was / were. Examples: *Luis wasn't at work yesterday.* *They weren't at school.* *I wasn't tired.*
3. 1.3 Were you at the party? — new: `Were you`, `Was she`, `Yes, I was`, `No, I wasn't`. Step: questions with was / were and short answers. Examples: *Were you at the party? Yes, I was.* *Was she at home? No, she wasn't.*
4. 1.4 Where were you last night? — new: `Where were`, `Who was`, `last night`. Step: Where / Who with was / were. Examples: *Where were you last night? I was at the movie theater.* *Who was with you? Diego was with me.*
5. 1.5 She was born in Mexico — new: `was born`, `were born`, `Where were you born?`, `When were you born?`. Step: was born. Examples: *She was born in Mexico.* *Where were you born? I was born in Spain.* *When were you born? I was born in May.*
6. 1.6 My sister is funny — new: `kind`, `funny`, `shy`, `friendly`, `quiet`, `serious`. Step: words only. Examples: *My sister is funny.* *Diego is quiet.* *My grandfather was kind.* *The teacher was serious.*
7. 1.7 What is she like? — new: `What is she like?`, `What was he like?`, `lazy`, `polite`. Step: What … like? asks for a description. Examples: *What is your sister like? She is friendly.* *What was your grandfather like? He was kind and quiet.*
8. 1.8 In nineteen ninety-eight — new: `thousand`, `nineteen ninety-eight`, `two thousand ten`, `What year`. Step: saying years. Examples: *I was born in nineteen ninety-eight.* *What year were you born?* *Ana was in Canada in two thousand ten.*
9. 1.9 She moved to Canada — new: `moved to`, `stayed`, `traveled`, `life`. Step: words only. Examples: *She moved to Canada in two thousand ten.* *They lived in Mexico.* *He stayed with his uncle.* *She has a good life.*
10. 1.10 Ten years ago — new: `ago`, `a long time ago`. Step: a length of time + ago. Examples: *She moved to Canada ten years ago.* *We were here two days ago.* *They lived in Spain a long time ago.*
11. 1.11 I had a dog — new: `had`, `went`. Step: some verbs have their own past form. Examples: *Ana had a rabbit ten years ago.* *We went to the beach last year.* *Did Luis go to school in Mexico? Yes, he did. He went to school in Mexico.*
12. 1.12 They are married — new: `married`, `single`, `boyfriend`, `girlfriend`, `wedding`, `couple`. Step: words only. Examples: *They are married.* *My brother is single.* *Their wedding was in June.* *Sofia's boyfriend is funny.*
13. 1.13 My parents met at school — new: `met`, `got married`, `grew up`. Step: words only. Examples: *My parents met at school.* *They got married in nineteen ninety-five.* *My father grew up in Spain.*
14. 1.14 When I was a child — new: `when I was a child`, `little`. Step: when + a past sentence. Examples: *When I was a child, I lived in Mexico.* *When my mother was young, she had long hair.* *When Luis was little, he was shy.*
15. 1.15 Review: a new family's story — no new language. Fresh people and photos; every unit step.
16. 1.16 Mission: *El álbum de la abuela* — no new language. Ana's grandmother shows her photo album: where the family was, when people were born, how her grandparents met.

Core patterns: *I was at home.* / *Were you at the party?* / *She was born in Mexico.* / *What was he like?* / *They moved here ten years ago.* / *We went to the beach.* / *When I was a child, I had a dog.*

A1+ items that return: family words, `older / younger`, `lives in`, `with him / her / them`, `yesterday`, `last year`, `Did you…?`.

### Unit 2: Places and Things, Compared

Status: lesson map approved by the user 2026-12-03 ("Approve Unit 2"). Revisits A1 and A1+ Unit 2 (places, objects, numbers, colors).

Goal: Describe and compare things and places, and say what was there before.

Lessons:

1. 2.1 It's made of wood — new: `made of`, `wood`, `metal`, `plastic`. Step: words only. Examples: *What is the chair made of? It's made of wood.* *The bottle is made of plastic.* *The door is made of metal.*
2. 2.2 Heavy and light — new: `heavy`, `light`, `soft`, `hard`, `round`, `square`, `box`. Step: words only. Examples: *The bag is heavy.* *The box is square.* *The sofa is soft.* *The table is round.*
3. 2.3 More comfortable than the chair — new: `more … than`, `beautiful`, `comfortable`, `modern`. Step: more + a long word + than. Examples: *The sofa is more comfortable than the chair.* *This house is more modern than that one.* *The park is more beautiful than the street.*
4. 2.4 The most famous building — new: `the most`, `popular`, `famous`. Step: the most + a long word. Examples: *This is the most expensive watch in the store.* *The museum is the most famous building in the city.* *It's the most popular restaurant in town.*
5. 2.5 Better and worse — new: `better`, `the best`, `worse`, `the worst`. Step: good and bad have their own comparing forms. Examples: *This phone is better than that one.* *It's the best restaurant in town.* *My old computer was worse.* *It was the worst hotel in the city.*
6. 2.6 As big as the blue bag — new: `as … as`, `not as … as`. Step: as + word + as for the same amount. Examples: *The red bag is as big as the blue bag.* *The bus is not as fast as the train.* *Diego is as tall as Luis.*
7. 2.7 Too heavy, big enough — new: `too heavy`, `enough`. Step: too + word, and word + enough. Examples: *The box is too heavy.* *The table is not big enough.* *The bag is big enough.*
8. 2.8 Four hundred fifty dollars — new: `two hundred`, `four hundred fifty`, `nine hundred ninety-nine`, `a thousand`. Step: words only. Examples: *The TV is four hundred fifty dollars.* *The sofa is nine hundred ninety-nine dollars.* *It's a thousand dollars.*
9. 2.9 There was a bookstore here — new: `there was`, `there were`, `there wasn't`, `there weren't`. Step: there was / were. Examples: *There was a bookstore here ten years ago.* *There were two parks.* *There weren't any cars on the street.*
10. 2.10 Was there a park here? — new: `Was there`, `Were there`, `farm`, `factory`. Step: questions with there was / were. Examples: *Was there a park here? Yes, there was.* *Were there any stores? No, there weren't.* *There was a farm here a long time ago.*
11. 2.11 I lost my wallet — new: `saw`, `found`, `lose`, `lost`, `put`. Step: words only. Examples: *I lost my wallet yesterday.* *Diego found it under the sofa.* *I saw your keys on the table.* *She put the keys in her bag.* *Did you lose your phone?*
12. 2.12 My laptop is newer — new: `laptop`, `tablet`, `screen`, `keyboard`, `charger`, `battery`. Step: words only. Examples: *My laptop is newer than my tablet.* *The screen is too small.* *I need a charger.* *The battery is old.*
13. 2.13 There is something in the box — new: `something`, `anything`, `nothing`, `everything`. Step: words for a thing we do not name. Examples: *There is something in the box.* *There isn't anything in the bag.* *There is nothing on the table.* *Everything is on the floor.*
14. 2.14 A quiet street, a crowded mall — new: `noisy`, `dirty`, `safe`, `dangerous`, `crowded`, `empty`. Step: words only. Examples: *The mall was crowded on Saturday.* *The park is safe.* *This street is noisy.* *The restaurant was empty.*
15. 2.15 Review: a new neighborhood — no new language.
16. 2.16 Mission: *El mercado de pulgas* — no new language. The four friends at a flea market: what things are made of, which one is better, what Luis lost and who found it.

Core patterns: *It's made of wood.* / *more comfortable than* / *the most famous* / *better than, the best* / *as big as* / *too heavy, big enough* / *There was a bookstore here.* / *I lost my wallet.*

A1+ items that return: `taller than`, `cheaper`, `more expensive`, `the biggest`, `this one / that one`, `Which ones?`, `light / dark`, `Is there…?`, numbers to 99.

### Unit 3: Personal Information, Work and Messages

Status: lesson map approved by the user 2026-12-03. Revisits A1 and A1+ Unit 3 (personal information, jobs, meeting people).

Goal: Fill out a form, talk about work and what it requires, and keep in touch by phone and online.

Lessons:

1. 3.1 Fill out this form — new: `form`, `fill out`, `first name`, `last name`, `date of birth`, `sign`. Step: words only. Examples: *Please fill out this form.* *What is your last name?* *Write your date of birth here.* *Please sign here.*
2. 3.2 Can I see your ID? — new: `ID`, `driver's license`, `signature`, `zip code`. Step: words only. Examples: *Can I see your ID, please?* *Here is my driver's license.* *What is your zip code?* *I need your signature here.*
3. 3.3 You have to sign the form — new: `have to`, `has to`, `show`. Step: have to + verb for what is necessary. Examples: *You have to sign the form.* *She has to show her ID.* *We have to pay today.*
4. 3.4 Do I have to pay today? — new: `don't have to`, `doesn't have to`, `Do I have to`. Step: the negative and question of have to. Examples: *You don't have to pay today.* *Do I have to fill out this form? Yes, you do.* *He doesn't have to work on Sunday.*
5. 3.5 I can fix cars — new: `fix`, `build`, `sell`, `customer`, `truck`. Step: words only. Examples: *I can fix cars.* *She sells clothes.* *He can drive a truck.* *They build houses.* *I help the customers.*
6. 3.6 My shift starts at six — new: `schedule`, `shift`, `day off`, `part-time`, `full-time`, `boss`. Step: words only. Examples: *My shift starts at six.* *Friday is my day off.* *I work part-time.* *My boss is friendly.* *This is my schedule.*
7. 3.7 I had to work on Sunday — new: `had to`, `didn't have to`. Step: have to in the past. Examples: *I had to work on Sunday.* *She didn't have to work last week.* *Did you have to pay? Yes, I did.*
8. 3.8 Send me a message — new: `call`, `text`, `message`, `send`, `answer`, `email`. Step: words only. Examples: *I call my mother every weekend.* *Luis sends a message to Ana.* *Please answer the phone.* *Text me tomorrow.* *I have a new email.*
9. 3.9 I sent you an email — new: `sent`, `wrote`, `got`, `read (past)`. Step: words only. Examples: *I sent you an email.* *Did you get my message? Yes, I got it.* *She wrote a long message.* *He read the email yesterday.*
10. 3.10 He told me his name — new: `say`, `said`, `tell`, `told`. Step: tell + the person. Examples: *She said hello.* *He told me his name.* *Tell me your address, please.* *What did she say?*
11. 3.11 Can I ask a question? — new: `ask`, `question`, `know`, `I don't know`. Step: words only. Examples: *Can I ask a question?* *Do you know the address? No, I don't know.* *Ask the teacher.* *I know the answer.*
12. 3.12 I think so — new: `think`, `I think so`, `I don't think so`, `maybe`. Step: I think + a sentence. Examples: *I think she is at work.* *Is Luis at home? I think so.* *Is the bank near here? I don't think so.* *Maybe he is busy.*
13. 3.13 She also speaks English — new: `also`, `again`, `only`, `together`. Step: words only. Examples: *Ana speaks Spanish. She also speaks English.* *Please call again tomorrow.* *I only work on weekends.* *We work together.*
14. 3.14 I buy tickets online — new: `internet`, `online`, `website`, `app`, `download`, `password`. Step: words only. Examples: *I buy tickets online.* *You have to download the app.* *You need a password.* *The form is on the website.*
15. 3.15 I worked there for five years — new: `How long`, `for five years`, `experience`. Step: for + a length of time, and How long…? Examples: *I worked in a hospital for five years.* *How long did you live in Mexico? I lived there for ten years.* *She has experience with children.* *I was a teacher in Mexico.*
16. 3.16 Review: a new job — no new language.
17. 3.17 Mission: *El primer día de trabajo* — no new language. Sofia's first day at a new job: the form, her ID, her schedule, and the messages she sends the others.

Core patterns: *Please fill out this form.* / *You have to sign here.* / *Do I have to pay today?* / *I had to work on Sunday.* / *I sent you an email.* / *He told me his name.* / *I think so.* / *I worked there for five years.*

A1+ items that return: `What do you do?`, `works in`, `want to be`, `start work / finish work`, `half past`, `Whose…?`, `speak`, contractions.

### Unit 4: Daily Life: Last Week and Next Week

Status: lesson map approved by the user 2026-12-03 ("Approve Unit 4"). The photo timeline for the `going to` lessons (4.8–4.12) is still an open decision. Revisits A1 and A1+ Unit 4 (home and daily life).

Goal: Tell what happened yesterday and last week with everyday verbs, and say what you are going to do.

Lessons:

1. 4.1 I got up at seven — new: `get up`, `got up`, `ate`, `drank`. Step: words only. Examples: *I got up at seven yesterday.* *She ate breakfast at home.* *He drank coffee.* *Did you get up early?*
2. 4.2 She made dinner — new: `made`, `came`, `left`, `took`. Step: words only. Examples: *She made dinner.* *He came home at six.* *I left home at eight.* *We took the bus.*
3. 4.3 I went to bed late — new: `go to bed`, `went to bed`, `slept`, `woke up`, `hours`. Step: words only. Examples: *I went to bed late.* *She slept for eight hours.* *Luis woke up at six.* *I go to bed at ten.*
4. 4.4 What did you do last night? — new: `What did you do`, `Where did you go`, `When did`, `What time did`. Step: a question word + did. Examples: *What did you do last night? I watched TV.* *Where did you go on Saturday? I went to the mall.* *What time did you get up? I got up at seven.*
5. 4.5 Nobody was at home — new: `everybody`, `nobody`, `somebody`, `anybody`. Step: words only. Examples: *Everybody was at home.* *Nobody made dinner.* *Is anybody at home?* *Somebody took my keys.*
6. 4.6 Quarter past seven — new: `quarter past`, `quarter to`. Step: quarter past / to on the clock. Examples: *It's quarter past seven.* *I got up at quarter to six.* *The class starts at quarter past nine.*
7. 4.7 I did the dishes — new: `do the dishes`, `do the laundry`, `take out the trash`, `make the bed`, `vacuum`. Step: words only. Examples: *I did the dishes last night.* *Luis took out the trash.* *She does the laundry on Saturday.* *Did you make the bed?*
8. 4.8 I'm going to cook dinner tonight — new: `going to cook`, `tonight`. Step: am / is / are going to + verb for a plan. Examples: *I'm going to cook dinner tonight.* *She's going to visit her grandmother tomorrow.* *We're going to clean the house on Saturday.*
9. 4.9 I'm not going to work tomorrow — new: `not going to`, `next week`, `next month`. Step: the negative of going to. Examples: *I'm not going to work tomorrow.* *He isn't going to come next week.* *They aren't going to come next month.*
10. 4.10 Are you going to study tonight? — new: `Are you going to`, `Is he going to`, `this weekend`. Step: questions with going to. Examples: *Are you going to study tonight? Yes, I am.* *Is he going to work this weekend? No, he isn't.*
11. 4.11 What are you going to do? — new: `What are you going to do`, `Where are you going to`, `next year`. Step: a question word + going to. Examples: *What are you going to do this weekend? I'm going to visit my parents.* *Where are you going to live next year?*
12. 4.12 In two days — new: `in two days`, `soon`, `later`, `plan`. Step: in + a length of time for the future. Examples: *The party is in two days.* *I'm going to call you later.* *We're going to visit Spain soon.* *What is the plan?*
13. 4.13 Our new neighborhood — new: `neighborhood`, `yard`, `garage`, `balcony`, `basement`. Step: words only. Examples: *Our new apartment has a balcony.* *The house has a big yard.* *The car is in the garage.* *It's a quiet neighborhood.*
14. 4.14 Yesterday, every day, tomorrow — new: `every day`, `every morning`, `every night`. Step: words only. Examples: *Ana gets up at six every day.* *Yesterday she got up at eight.* *Tomorrow she's going to get up at six.* *I drink coffee every morning.*
15. 4.15 Review: a new family's week — no new language.
16. 4.16 Mission: *Una semana ocupada* — no new language. Luis's week: what he did on the days behind him and what he is going to do on the days ahead, with the friends asking.

Core patterns: *I got up at seven.* / *She made dinner.* / *What did you do last night?* / *Nobody was at home.* / *I'm going to cook dinner tonight.* / *Are you going to study tonight?* / *The party is in two days.*

A1+ items that return: the regular past (`cleaned`, `washed`, `worked`, `watched`), `Did you…?`, `last week`, `half past`, `twice a week`, `and then`, `upstairs / downstairs`, `turn on / turn off`.

### Unit 5: Food, Restaurants and Shopping

Status: lesson map approved by the user 2026-12-03 ("Approve Unit 5"). Revisits A1 and A1+ Unit 5 (food, drinks and shopping).

Goal: Follow a recipe, eat out, and buy, try on and return things.

Lessons:

1. 5.1 Too much salt — new: `too much`, `too many`, `oil`, `pepper`. Step: too much / too many. Examples: *There is too much salt in the soup.* *There are too many onions.* *I ate too much cake.*
2. 5.2 Cut the onions — new: `cut`, `mix`, `add`, `boil`, `fry`, `bake`. Step: words only. Examples: *Cut the onions.* *Add the salt.* *Boil the water.* *Fry the eggs.* *Mix the butter and the sugar.*
3. 5.3 First, next, then — new: `recipe`, `next`, `minutes`, `pan`, `bowl`, `oven`. Step: words only. Examples: *This is my grandmother's recipe.* *First, cut the tomatoes. Next, add the oil.* *Bake it for twenty minutes.* *Put the eggs in a bowl.*
4. 5.4 We don't have enough eggs — new: `flour`, `a bag of`, `a can of`, `a box of`. Step: enough + a thing. Examples: *We don't have enough eggs.* *Is there enough flour? Yes, there is.* *We need a bag of rice and a can of tomatoes.*
5. 5.5 I bought a jacket — new: `bought`, `paid`, `cost`, `spend`, `spent`, `card`. Step: words only. Examples: *I bought a jacket yesterday.* *It cost fifty dollars.* *How much did it cost?* *She paid with a card.* *We spent a lot of money.*
6. 5.6 Are you ready to order? — new: `order`, `ready`, `dessert`, `steak`, `fries`, `tip`. Step: words only. Examples: *Are you ready to order?* *I'd like the steak, please.* *Would you like dessert?* *We left a tip.*
7. 5.7 It was delicious — new: `delicious`, `sweet`, `salty`, `spicy`, `fresh`, `terrible`. Step: words only. Examples: *How was the soup? It was delicious.* *The salad was fresh.* *The cake is too sweet.* *The coffee was terrible.*
8. 5.8 Can I try on this jacket? — new: `try on`, `size`, `medium`, `large`, `fitting room`. Step: words only. Examples: *Can I try on this jacket?* *What size are you? I'm a medium.* *The fitting room is on the left.* *Do you have it in a large?*
9. 5.9 It doesn't fit — new: `fit`, `tight`, `loose`, `another`. Step: words only. Examples: *This shirt doesn't fit.* *It's too tight.* *The pants are too loose.* *Do you have another color?*
10. 5.10 I'd like to return this — new: `return`, `receipt`, `refund`, `exchange`, `broken`. Step: words only. Examples: *I'd like to return this watch.* *It's broken.* *Do you have the receipt?* *Can I have a refund?* *Can I exchange it?*
11. 5.11 The shoes are on sale — new: `on sale`, `percent off`, `discount`, `cash`, `credit card`. Step: words only. Examples: *The shoes are on sale.* *They're twenty percent off.* *Can I pay with cash?* *Is there a discount?*
12. 5.12 We're going to invite ten guests — new: `invite`, `guest`, `bring`, `brought`. Step: words only. Examples: *We're going to invite ten guests.* *Diego is going to bring the drinks.* *Sofia brought a cake last year.* *What are you going to bring?*
13. 5.13 A pound of cheese, please — new: `pound`, `half a pound`, `dozen`, `slice`. Step: words only. Examples: *A pound of cheese, please.* *I need a dozen eggs.* *Would you like a slice of cake?* *Half a pound of butter, please.*
14. 5.14 Review: a dinner for friends — no new language.
15. 5.15 Mission: *La cena de cumpleaños* — no new language. The friends plan, shop and cook a birthday dinner for Diego, return a jacket that does not fit, and end the day at a restaurant.

Core patterns: *There is too much salt.* / *First, cut the tomatoes. Next, add the oil.* / *We don't have enough eggs.* / *I bought a jacket. It cost fifty dollars.* / *Can I try on this jacket?* / *It doesn't fit.* / *I'd like to return this.*

A1+ items that return: `a lot of / a few / a little`, `How much…?`, `I'd like`, `Anything else?`, `cheaper / more expensive`, compound prices, `a piece of`, `before / after`.

### Unit 6: Trips and Travel

Status: lesson map approved by the user 2026-12-03 ("Approve Unit 6"). Revisits A1 and A1+ Unit 6 (around town and traveling).

Goal: Tell about a trip, manage a hotel and an airport, and say what will happen.

Lessons:

1. 6.1 We took a trip — new: `trip`, `vacation`, `travel`, `tourist`, `luggage`, `flight`. Step: words only. Examples: *We took a trip to the beach.* *Our flight leaves at nine.* *They are on vacation.* *I like to travel.*
2. 6.2 We flew to Canada — new: `fly`, `flew`, `drove`, `rode`. Step: words only. Examples: *We flew to Canada.* *Luis drove to the airport.* *She rode her bike to the station.* *Did you fly or drive?*
3. 6.3 I'd like to check in — new: `check in`, `check out`, `front desk`, `towel`, `pillow`, `blanket`. Step: words only. Examples: *I'd like to check in, please.* *What time do we have to check out?* *Ask at the front desk.* *I need a towel and a pillow.*
4. 6.4 The bus will arrive at six — new: `will`, `I'll`. Step: will + verb for what comes later. Examples: *The bus will arrive at six.* *I'll call you tonight.* *The flight will leave from gate four.*
5. 6.5 The train won't leave on time — new: `won't`, `delayed`, `canceled`. Step: the negative of will. Examples: *The flight is delayed. It won't leave at nine.* *I won't be late.* *The train is canceled.*
6. 6.6 Will the flight be on time? — new: `Will it`, `Will you`, `Yes, it will`, `No, it won't`. Step: questions with will and short answers. Examples: *Will the flight be on time? Yes, it will.* *Will you be at the station? No, I won't.*
7. 6.7 Here is your boarding pass — new: `boarding pass`, `security`, `seat`, `window seat`, `aisle seat`, `baggage claim`. Step: words only. Examples: *Here is your boarding pass.* *Would you like a window seat?* *You have to go to security.* *Where is the baggage claim?*
8. 6.8 I'll carry it — new: `carry`, `Don't worry`, `No problem`. Step: words only. Examples: *Your suitcase is heavy. I'll carry it.* *Don't worry. I'll help you.* *Can you carry my bag? No problem.*
9. 6.9 We missed the bus — new: `miss`, `forgot`, `problem`, `information desk`. Step: words only. Examples: *We missed the bus.* *I forgot my passport.* *What's the problem?* *Ask at the information desk.* *I lost my ticket.*
10. 6.10 I couldn't find my ticket — new: `couldn't`, `could (past)`. Step: could / couldn't as the past of can. Examples: *I couldn't find my ticket.* *We couldn't see the sea from our room.* *Could you swim when you were a child? Yes, I could.*
11. 6.11 We took a tour — new: `tour`, `guide`, `souvenir`, `view`, `island`. Step: words only. Examples: *We took a tour of the city.* *The view was beautiful.* *The guide was friendly.* *I bought a souvenir.*
12. 6.12 How was your trip? — new: `amazing`, `boring`, `fun`, `interesting`, `wonderful`. Step: words only. Examples: *How was your trip? It was amazing.* *The museum was boring.* *The tour was interesting.* *We had a wonderful time.*
13. 6.13 How far is the beach? — new: `north`, `south`, `east`, `west`, `miles`, `How far`. Step: words only. Examples: *How far is the beach? It's ten miles from here.* *The airport is north of the city.* *We drove south.*
14. 6.14 Review: three trips — no new language.
15. 6.15 Mission: *El viaje a la costa* — no new language. The friends fly to the coast: a delayed flight, a hotel check-in, a lost bag found, and what they will do the next day.

Core patterns: *We flew to Canada.* / *I'd like to check in.* / *The bus will arrive at six.* / *It won't leave at nine.* / *Will the flight be on time?* / *I'll carry it.* / *I couldn't find my ticket.* / *How was your trip?*

A1+ items that return: `platform`, `gate`, `passport`, `suitcase`, `one-way / round-trip`, `late / on time / early`, `reservation`, `Could you tell me where…?`, `Don't forget`.

### Unit 7: Health, Weather and Free Time

Status: lesson map approved by the user 2026-12-03 ("Approve Unit 7"). Revisits A1 and A1+ Unit 7 (everyday needs, plans and free time).

Goal: See a doctor and follow advice, talk about the weather to come, make plans, and use past, present and future together.

Lessons:

1. 7.1 I have an appointment at ten — new: `appointment`, `clinic`, `dentist`, `patient`, `waiting room`. Step: words only. Examples: *I have an appointment at ten.* *I'd like to make an appointment.* *The dentist is busy today.* *Please sit in the waiting room.*
2. 7.2 My back hurts — new: `back`, `shoulder`, `knee`, `neck`, `stomach`, `sore throat`. Step: words only. Examples: *My back hurts.* *I have a sore throat.* *His knee hurts.* *What's wrong? My neck hurts.*
3. 7.3 You should drink water — new: `should`, `shouldn't`, `rest`. Step: should + verb for advice. Examples: *You should drink water.* *You shouldn't go to work today.* *She should rest.*
4. 7.4 What should I do? — new: `Should I`, `What should I do?`, `medicine`, `pill`. Step: questions with should. Examples: *Should I take this medicine? Yes, you should.* *What should I do? You should see a doctor.* *Take one pill.*
5. 7.5 Twice a day, with food — new: `once a day`, `twice a day`, `every six hours`, `drops`, `cream`, `label`. Step: words only. Examples: *Take one pill twice a day.* *Take it with food.* *Use the drops every six hours.* *Read the label.*
6. 7.6 I feel better today — new: `felt`, `a cold`, `the flu`, `feel better`. Step: words only. Examples: *I felt sick yesterday.* *Ana had a cold last week.* *I feel better today.* *He has the flu.*
7. 7.7 Thirty degrees and dry — new: `temperature`, `degrees`, `storm`, `foggy`, `dry`, `forecast`. Step: words only. Examples: *It's thirty degrees today.* *There was a storm last night.* *What is the temperature?* *It's foggy this morning.*
8. 7.8 It will probably rain — new: `probably`, `sure`, `I'm not sure`. Step: words only. Examples: *It will probably rain tomorrow.* *Will it snow this weekend? I'm not sure.* *It will be sunny on Saturday.* *Are you sure?*
9. 7.9 Forests, hills and the coast — new: `forest`, `hill`, `desert`, `field`, `coast`, `countryside`. Step: words only. Examples: *We walked in the forest.* *The desert is hot and dry.* *Their house is on a hill.* *I grew up in the countryside.*
10. 7.10 We recycle at home — new: `recycle`, `save`, `waste`, `lights`, `energy`. Step: words only. Examples: *We recycle plastic and glass.* *Turn off the lights.* *Don't waste water.* *You should save energy.*
11. 7.11 She drives carefully — new: `quickly`, `carefully`, `quietly`, `well`. Step: a word + -ly says how someone does it. Examples: *She drives carefully.* *He speaks English well.* *Please speak quietly.* *The children eat quickly.*
12. 7.12 We went camping — new: `go shopping`, `go camping`, `go fishing`, `go hiking`. Step: go + an -ing activity. Examples: *We went camping last weekend.* *I'm going to go shopping tomorrow.* *My father goes fishing every weekend.* *Let's go hiking.*
13. 7.13 We saw a concert — new: `concert`, `festival`, `stage`, `band`, `movie`, `event`. Step: words only. Examples: *We saw a concert on Saturday.* *The festival was fun.* *It's my favorite band.* *The band is on the stage.* *Let's watch a movie tonight.*
14. 7.14 Are you free on Saturday? — new: `free`, `How about`, `Sounds good`, `See you there`. Step: words only. Examples: *Are you free on Saturday?* *How about a movie?* *Sounds good. I'll buy the tickets.* *See you there.*
15. 7.15 I feed the cat every morning — new: `feed`, `take care of`, `vet`, `healthy`, `leash`. Step: words only. Examples: *I feed the cat every morning.* *You should take Max to the vet.* *Luna is healthy.* *I take care of my sister's dog.*
16. 7.16 I'm going to take a course — new: `course`, `learn`, `practice`, `homework`, `test`, `pass`. Step: words only. Examples: *I'm going to take an English course.* *She passed the test.* *You should practice every day.* *I have to do my homework.* *I want to learn English.*
17. 7.17 Ten years ago, these days, one day — new: `these days`, `in the future`, `one day`. Step: words only. Examples: *Ten years ago I lived in Mexico.* *These days I live here.* *One day I'm going to visit Spain.* *In the future I will have a house.*
18. 7.18 Review: one busy weekend — no new language.
19. 7.19 Mission: *El fin de semana de todos* — no new language. A weekend for all four: a clinic visit and its advice, the forecast, a plan made by message, and a day out that ends with what each one is going to do next.

Core patterns: *I have an appointment at ten.* / *You should drink water.* / *What should I do?* / *It will probably rain.* / *She drives carefully.* / *We went camping.* / *Are you free on Saturday?* / *One day I'm going to visit Spain.*

A1+ items that return: `What's wrong?`, `hurts`, `headache / fever / cough`, `Why / Because`, `It's raining`, `like + -ing`, `good at`, `Would you like to…?`, `I'd love to`, `the tallest`, `can / can't`.

## Coverage

Every item of the benchmark's A2 grammar row and A2 topic column has a first lesson.

| Benchmark item (A2) | Lessons |
|---|---|
| `was / were` | 1.1–1.5, 2.9–2.10 |
| irregular past | 1.11, 1.13, 2.11, 3.9, 3.10, 4.1–4.3, 5.5, 5.12, 6.2, 6.9, 7.6 |
| `going to` | 4.8–4.12 |
| `will` | 6.4–6.6, 6.8, 7.8 |
| comparatives and superlatives | 2.3–2.6 |
| `have to` | 3.3, 3.4, 3.7 |
| `should` | 7.3, 7.4 |
| `could` | 6.10 |
| countable and uncountable | 5.1, 5.4, 5.13 |
| Personality, life events, relationships | 1.6, 1.7, 1.9, 1.12, 1.13 |
| Materials, comparing things | 2.1–2.7 |
| Forms and ID, job skills, schedules | 3.1–3.7, 3.15 |
| Describing and comparing homes, neighbors | 2.14, 4.13 |
| Last week and yesterday, plans for tomorrow | 4.1–4.5, 4.8–4.12, 4.14 |
| Recipes, restaurant, clothes shopping, returns | 5.2–5.4, 5.6–5.11 |
| Trips, hotel, airport, travel problems | 6.1–6.3, 6.7, 6.9, 6.11–6.13 |
| Doctor's visit, appointments, advice | 7.1–7.6 |
| Climate, landscapes, environment at home | 7.7–7.10 |
| Past weekends, events, making plans | 7.12–7.14 |
| Animal care, describing animals | 7.15 |
| Courses, studying, adult education | 7.16 |
| Internet, apps, online forms | 2.12, 3.8, 3.14 |

Size: 114 lessons (100 teaching lessons, 7 reviews, 7 missions) and 423 new items, of which more than thirty are irregular past forms.

## Left for A2+

A2+ X.Y follows A2 X.Y. Besides the grammar kept for it above, A2+ takes: more irregular past forms (`gave`, `knew`, `thought`, `ran`, `swam`, `sang`, `wore`, `spoke`, `began`, `broke`, `fell`, `heard`), `must / mustn't`, `might`, `myself / yourself`, the remaining Oxford A2 words, and the A2+ column of the topic ladders.

## Needs approval before building

1. ~~Each unit's lesson map above.~~ Done: all seven unit maps approved 2026-12-03. What stays open is the go-ahead to build each unit.
2. **The proposed rule** on regular `-ed` and `-er / -est` forms.
3. **Photo timeline for the future.** `scripts/content_engine/author.py` accepts only yesterday or today as the bigger photo, and the app fades tomorrow. Lessons 4.8–4.12 need tomorrow unfaded and selectable as the bigger photo. This is a change to shared lesson behavior and is not designed around here.
4. **Pronunciation pass marks.** Any level that is not A1 gets the stricter marks today (65% accuracy and 75% completeness, against 30% and 60% in A1 and A1+). A2 would get them automatically.
5. **Course registration** (`backend/courses.json`, an `a2` block in `content-standards.json` with A1 and A1+ as prior courses, `mobile/release-integrity.json`, the pinned course lists in tests) happens with the first built unit.
