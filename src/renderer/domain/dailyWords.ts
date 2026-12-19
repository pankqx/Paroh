/*
 * Daily English: one everyday word and one Gen Z word a day, offline, with a plain meaning and two examples.
 * The pick comes from the date alone, so the same words show all day on every device, new ones arrive at
 * midnight, and no word comes back until the whole list has been shown once.
 */

export interface DailyWord {
  word: string;
  meaning: string;
  examples: readonly [string, string];
}

const w = (word: string, meaning: string, a: string, b: string): DailyWord => ({ word, meaning, examples: [a, b] });

/** Useful, intermediate words that make everyday English sound sharper. */
export const EVERYDAY_WORDS: readonly DailyWord[] = [
  w('meticulous', 'Very careful about every small detail.', 'She keeps meticulous notes for every class.', 'The repair was meticulous; you cannot even see the crack now.'),
  w('candid', 'Honest and direct, even when the truth is awkward.', 'Thanks for being candid about what went wrong.', 'In a candid interview, he admitted he almost quit.'),
  w('procrastinate', 'To keep delaying something you should do.', 'I always procrastinate when the task feels too big.', 'Stop procrastinating and send the email now.'),
  w('resilient', 'Able to recover quickly after something hard.', 'Kids are more resilient than we think.', 'After two failed launches, the team stayed resilient and tried again.'),
  w('ambiguous', 'Unclear; it could mean more than one thing.', 'His reply was ambiguous, so I asked again.', 'The instructions were ambiguous about the deadline.'),
  w('pragmatic', 'Practical; focused on what actually works.', 'Let’s be pragmatic and fix the biggest bug first.', 'She took a pragmatic approach and rented instead of buying.'),
  w('eloquent', 'Able to speak or write clearly and beautifully.', 'Her speech was short but eloquent.', 'He gave an eloquent answer to a tricky question.'),
  w('diligent', 'Hard-working and careful.', 'A diligent student reviews notes every evening.', 'Thanks to diligent testing, the app rarely crashes.'),
  w('tedious', 'Long, slow and boring.', 'Filling in the same form ten times is tedious.', 'The work was tedious, but the result was worth it.'),
  w('inevitable', 'Certain to happen; impossible to avoid.', 'Some mistakes are inevitable when you learn something new.', 'With this traffic, being late felt inevitable.'),
  w('frugal', 'Careful not to spend more money than needed.', 'Living frugally helped him save for a laptop.', 'She is frugal with food and never wastes leftovers.'),
  w('versatile', 'Able to do many different things well.', 'A good jacket is versatile enough for work and weekends.', 'Python is a versatile language.'),
  w('nostalgic', 'Feeling happy and a little sad about the past.', 'Old songs make me nostalgic about school days.', 'Looking at the photos, we all felt nostalgic.'),
  w('skeptical', 'Doubtful; not easily convinced.', 'I’m skeptical of apps that promise overnight results.', 'Investors were skeptical at first, then the numbers came in.'),
  w('spontaneous', 'Done on impulse, without planning.', 'We took a spontaneous trip to the beach.', 'Her spontaneous laugh made everyone relax.'),
  w('tenacious', 'Refusing to give up.', 'Be tenacious; most people quit after the first no.', 'The tenacious reporter kept asking until she got an answer.'),
  w('obsolete', 'No longer used because something newer replaced it.', 'Floppy disks are obsolete now.', 'Without updates, the software will soon be obsolete.'),
  w('plausible', 'Reasonable and possibly true.', 'That’s a plausible excuse, but is it the real one?', 'The detective found a plausible explanation.'),
  w('profound', 'Very deep or intense.', 'The book had a profound effect on how I see money.', 'There was a profound silence after the news.'),
  w('reluctant', 'Not wanting to do something.', 'He was reluctant to speak in front of the class.', 'I’m reluctant to lend my notes again.'),
  w('scrutinize', 'To examine something very closely.', 'Recruiters scrutinize every line of your resume.', 'Scrutinize the contract before you sign it.'),
  w('subtle', 'Small and not obvious, but noticeable.', 'There’s a subtle difference between the two colours.', 'She gave me a subtle hint to stop talking.'),
  w('sustainable', 'Able to continue for a long time without harm.', 'Is this work schedule sustainable?', 'They switched to sustainable packaging.'),
  w('transparent', 'Open and honest, with nothing hidden.', 'The company is transparent about its prices.', 'Be transparent with your team about the delay.'),
  w('vivid', 'Very clear, bright or detailed.', 'I still have a vivid memory of that trip.', 'The painting uses vivid blues and greens.'),
  w('whimsical', 'Playful and unusual in a charming way.', 'The café has a whimsical, fairy-tale design.', 'Her drawings are whimsical and full of tiny animals.'),
  w('zealous', 'Full of strong energy for a cause or task.', 'He’s zealous about keeping the code clean.', 'The zealous fans arrived hours early.'),
  w('adamant', 'Firm; refusing to change your mind.', 'She was adamant that she had locked the door.', 'He remained adamant about paying for dinner.'),
  w('benevolent', 'Kind and wanting to help others.', 'A benevolent neighbour fixed our gate for free.', 'The trust is run by a benevolent group of retired teachers.'),
  w('coherent', 'Clear, logical and easy to follow.', 'Make sure your essay has a coherent argument.', 'He was too tired to give a coherent answer.'),
  w('compelling', 'So interesting or convincing that you pay attention.', 'The film tells a compelling story.', 'She made a compelling case for the new design.'),
  w('concise', 'Short and clear, using few words.', 'Keep your summary concise: three lines at most.', 'His feedback was concise and useful.'),
  w('conscientious', 'Careful to do things well and correctly.', 'A conscientious worker double-checks the numbers.', 'She is conscientious about replying to every message.'),
  w('cumbersome', 'Big, heavy or complicated, so hard to use.', 'The old booking process was cumbersome.', 'Carrying a cumbersome suitcase up the stairs is no fun.'),
  w('daunting', 'Making you feel a bit scared or unsure you can do it.', 'Starting a new job in a new city is daunting.', 'The exam syllabus looked daunting at first.'),
  w('deliberate', 'Done on purpose, after thinking.', 'It was a deliberate choice to keep the design simple.', 'She spoke in slow, deliberate words.'),
  w('empathy', 'The ability to understand how someone else feels.', 'Good managers lead with empathy.', 'He showed real empathy when I told him about my week.'),
  w('endeavour', 'A serious effort to do something new or hard.', 'Starting a business is a risky endeavour.', 'We wish you luck in all your future endeavours.'),
  w('exasperated', 'Very annoyed because something keeps going wrong.', 'She gave an exasperated sigh as the Wi-Fi dropped again.', 'The teacher was exasperated by the constant chatter.'),
  w('feasible', 'Possible and practical to do.', 'Is it feasible to finish the app by March?', 'Working from home made the plan feasible.'),
  w('fluctuate', 'To go up and down often.', 'Vegetable prices fluctuate with the seasons.', 'My mood fluctuates when I don’t sleep well.'),
  w('genuine', 'Real and sincere, not fake.', 'Her smile looked genuine.', 'Is this a genuine leather bag?'),
  w('gratitude', 'The feeling of being thankful.', 'I wrote three lines of gratitude in my journal.', 'He expressed his gratitude to everyone who helped.'),
  w('hesitant', 'Slow to act or speak because you are unsure.', 'She was hesitant to ask for a raise.', 'He gave a hesitant nod.'),
  w('impeccable', 'Perfect, with no mistakes.', 'The hotel service was impeccable.', 'She has impeccable timing with jokes.'),
  w('impulsive', 'Acting suddenly without thinking first.', 'I made an impulsive purchase at midnight.', 'Try not to be impulsive when you are angry.'),
  w('incentive', 'Something that encourages you to do something.', 'The discount is a good incentive to pay early.', 'Streaks give me an incentive to write daily.'),
  w('indifferent', 'Not caring either way.', 'He seemed indifferent to the result.', 'I’m indifferent about where we eat tonight.'),
  w('ingenious', 'Very clever and original.', 'What an ingenious way to store cables!', 'She came up with an ingenious fix for the bug.'),
  w('inquisitive', 'Curious and eager to learn by asking questions.', 'Inquisitive kids ask “why” all day.', 'Stay inquisitive; that’s how you grow.'),
  w('intricate', 'Having many small parts or details.', 'The temple walls have intricate carvings.', 'The plot of the series is intricate but rewarding.'),
  w('intuitive', 'Easy to understand without being taught.', 'The app’s design is intuitive.', 'She has an intuitive sense of what people need.'),
  w('jeopardize', 'To put something at risk.', 'Missing the deadline could jeopardize the project.', 'Don’t jeopardize your health for a few extra hours of work.'),
  w('lenient', 'Not strict; allowing more than expected.', 'The teacher was lenient about late homework.', 'Some banks are more lenient with first-time borrowers.'),
  w('lucid', 'Clear and easy to understand.', 'He gave a lucid explanation of recursion.', 'After coffee, my thoughts were finally lucid.'),
  w('mediocre', 'Only average; not very good.', 'The food was mediocre for the price.', 'Don’t settle for mediocre work.'),
  w('mitigate', 'To make something bad less serious.', 'Backups mitigate the risk of losing data.', 'Planting trees can help mitigate the heat.'),
  w('mundane', 'Ordinary and dull.', 'Even mundane tasks feel better with music.', 'The story turns a mundane day into an adventure.'),
  w('negligible', 'So small it does not matter.', 'The price difference is negligible.', 'The update had a negligible effect on battery life.'),
  w('nuance', 'A small, subtle difference in meaning or feeling.', 'Translation loses some nuance.', 'She understands the nuances of office politics.'),
  w('oblivious', 'Not aware of what is happening around you.', 'He was oblivious to the rain, lost in his book.', 'She seemed oblivious to the noise.'),
  w('overwhelmed', 'Feeling there is too much to handle.', 'I felt overwhelmed by all the notifications.', 'Break it into small steps so you don’t get overwhelmed.'),
  w('paramount', 'More important than anything else.', 'Safety is paramount on a construction site.', 'For this app, privacy is paramount.'),
  w('perseverance', 'Continuing to try even when it is hard.', 'Learning a language takes perseverance.', 'Her perseverance finally paid off with a job offer.'),
  w('pivotal', 'Extremely important at a turning point.', 'That internship was pivotal for my career.', 'The last over was the pivotal moment of the match.'),
  w('prioritize', 'To decide what is most important and do it first.', 'Prioritize the tasks due this week.', 'She learned to prioritize sleep over late-night scrolling.'),
  w('prudent', 'Sensible and careful about the future.', 'It’s prudent to keep some savings for emergencies.', 'A prudent driver slows down in the rain.'),
  w('punctual', 'Arriving or doing things exactly on time.', 'He is always punctual for meetings.', 'Trains in some countries are famously punctual.'),
  w('redundant', 'Not needed because it repeats something else.', 'Delete the redundant sentences in your essay.', 'Two chargers for one phone feels redundant.'),
  w('reiterate', 'To say something again for emphasis.', 'Let me reiterate: the deadline is Friday.', 'She reiterated her offer to help.'),
  w('relentless', 'Never stopping or getting weaker.', 'The relentless rain flooded the street.', 'He is relentless about improving his skills.'),
  w('reminisce', 'To talk or think happily about the past.', 'We reminisced about our first year at college.', 'Grandpa loves to reminisce about his village.'),
  w('robust', 'Strong and unlikely to break or fail.', 'We need a robust backup system.', 'The phone has a robust metal frame.'),
  w('serene', 'Calm and peaceful.', 'The lake looked serene at sunrise.', 'She kept a serene face during the chaos.'),
  w('sincere', 'Honest and meaning what you say.', 'Please accept my sincere apologies.', 'His thanks felt sincere, not polite.'),
  w('sporadic', 'Happening sometimes, not regularly.', 'My gym visits have been sporadic this month.', 'There were sporadic showers all afternoon.'),
  w('stringent', 'Very strict.', 'The lab has stringent safety rules.', 'Airports have stringent checks on liquids.'),
  w('succinct', 'Brief and clearly expressed.', 'Give me a succinct answer: yes or no?', 'Her succinct summary saved the meeting.'),
  w('superficial', 'Only on the surface; not deep.', 'The scratch is superficial and will heal fast.', 'Their friendship felt superficial.'),
  w('tangible', 'Real and able to be seen or measured.', 'We need tangible results, not promises.', 'Holding the printed book made it feel tangible.'),
  w('tentative', 'Not definite; may change.', 'We have a tentative plan for Saturday.', 'She took a tentative step onto the ice.'),
  w('thorough', 'Complete and careful, covering everything.', 'Do a thorough check before you submit.', 'The doctor gave him a thorough examination.'),
  w('trivial', 'Small and unimportant.', 'Don’t argue over trivial things.', 'Fixing the typo was trivial.'),
  w('ubiquitous', 'Found everywhere.', 'Smartphones are ubiquitous now.', 'Tea stalls are ubiquitous in Indian cities.'),
  w('undermine', 'To slowly weaken something.', 'Constant criticism can undermine confidence.', 'Rumours undermined trust in the team.'),
  w('unprecedented', 'Never happened before.', 'The city saw unprecedented rainfall this year.', 'The game had an unprecedented number of players.'),
  w('viable', 'Able to work successfully.', 'Is this a viable business idea?', 'Solar power is a viable option for our home.'),
  w('vulnerable', 'Easily hurt or harmed.', 'Old software is vulnerable to attacks.', 'It takes courage to be vulnerable with friends.'),
  w('wary', 'Careful because something might be dangerous.', 'Be wary of links in unknown messages.', 'The cat was wary of the new visitor.'),
  w('articulate', 'Able to express ideas clearly.', 'She is articulate in interviews.', 'Try to articulate what exactly is bothering you.'),
  w('assertive', 'Confident and direct about what you want.', 'Be assertive when you set boundaries.', 'An assertive tone helped her lead the meeting.'),
  w('collaborate', 'To work together with others.', 'We collaborated on the hackathon project.', 'Designers and developers should collaborate early.'),
  w('comprehensive', 'Including everything needed.', 'This is a comprehensive guide to the exam.', 'The insurance offers comprehensive cover.'),
  w('contemplate', 'To think about something carefully for a while.', 'I’m contemplating a move to Bangalore.', 'She sat by the window, contemplating her next step.'),
  w('convey', 'To communicate an idea or feeling.', 'Emojis help convey tone in texts.', 'The poster conveys the message in one glance.'),
  w('credible', 'Believable and trustworthy.', 'Use credible sources in your research paper.', 'His story didn’t sound credible.'),
  w('crucial', 'Extremely important.', 'Sleep is crucial before an exam.', 'The first five minutes of a talk are crucial.'),
  w('elaborate', 'To explain in more detail; or, detailed and complex.', 'Could you elaborate on your idea?', 'They planned an elaborate surprise party.'),
  w('emphasize', 'To show that something is especially important.', 'The coach emphasized teamwork.', 'Use bold text to emphasize key points.'),
  w('evident', 'Clear and easy to see.', 'It was evident that she had practised a lot.', 'His excitement was evident in his voice.'),
  w('facilitate', 'To make something easier to happen.', 'A good tool facilitates teamwork.', 'She facilitated the workshop on design.'),
  w('hectic', 'Very busy and rushed.', 'It’s been a hectic week at work.', 'Mornings are hectic with two kids.'),
  w('anticipate', 'To expect something and prepare for it.', 'We anticipate a busy weekend at the shop.', 'Good players anticipate the next move.'),
  w('accomplish', 'To succeed in doing something.', 'What do you want to accomplish this year?', 'We accomplished more than we planned.'),
  w('adaptable', 'Able to change to suit new situations.', 'Startups need adaptable people.', 'This recipe is adaptable for vegans.'),
  w('apprehensive', 'A little worried about what might happen.', 'I felt apprehensive before the interview.', 'She was apprehensive about driving at night.'),
  w('brevity', 'Using few words; shortness.', 'Brevity is the soul of wit.', 'I appreciated the brevity of the meeting.'),
  w('deteriorate', 'To become worse over time.', 'The road has deteriorated after the rains.', 'Without care, the old photos will deteriorate.'),
  w('diplomatic', 'Careful to deal with people without upsetting them.', 'Give a diplomatic answer if you disagree with your manager.', 'She was diplomatic about the bad design.'),
  w('exuberant', 'Full of energy and happiness.', 'The exuberant crowd cheered every goal.', 'Their puppy is exuberant in the mornings.'),
  w('serendipity', 'A lucky discovery made by chance.', 'Meeting my co-founder at a bus stop was pure serendipity.', 'Some of the best songs come from serendipity.'),
  w('ephemeral', 'Lasting a very short time.', 'Stories on social media are ephemeral.', 'The beauty of cherry blossoms is ephemeral.'),
  w('introspective', 'Looking inward at your own thoughts and feelings.', 'Journaling makes me more introspective.', 'He was quiet and introspective after the trip.'),
  w('cognizant', 'Aware of something.', 'Be cognizant of the time difference when you call.', 'We are cognizant of the risks.'),
  w('dilemma', 'A hard choice between two options.', 'I’m in a dilemma: job offer or higher studies?', 'The film shows a moral dilemma.'),
  w('discreet', 'Careful not to attract attention or share secrets.', 'Please be discreet about the surprise.', 'A discreet tattoo on the wrist.'),
  w('eccentric', 'Unusual in a harmless, interesting way.', 'Our eccentric neighbour walks his cat on a leash.', 'The professor had eccentric habits.'),
  w('empower', 'To give someone the confidence or power to act.', 'Good teachers empower students.', 'The app empowers users to own their data.'),
  w('gregarious', 'Enjoying being with other people.', 'She is gregarious and loves parties.', 'Dogs are gregarious animals.'),
  w('immaculate', 'Perfectly clean or tidy.', 'His desk is always immaculate.', 'The car looked immaculate after the wash.'),
  w('lethargic', 'Tired and lacking energy.', 'I feel lethargic after a heavy lunch.', 'The heat made everyone lethargic.'),
  w('magnanimous', 'Generous and forgiving, especially to a rival.', 'He was magnanimous in victory.', 'It was magnanimous of her to share the credit.'),
  w('novice', 'A beginner.', 'I’m a novice at chess.', 'The course is designed for novices.'),
  w('opportune', 'Happening at a good or convenient time.', 'This is an opportune moment to ask for help.', 'The sale came at an opportune time.'),
  w('quintessential', 'The most typical example of something.', 'Chai and samosa is the quintessential rainy-day snack.', 'She is the quintessential team player.'),
  w('rapport', 'A friendly connection and understanding.', 'She quickly built rapport with the client.', 'Good rapport makes teamwork easy.'),
  w('tactful', 'Careful not to upset people with what you say.', 'Be tactful when giving feedback.', 'That was a tactful way to say no.'),
  w('unanimous', 'Agreed by everyone.', 'The decision was unanimous.', 'The team gave a unanimous yes.'),
  w('voracious', 'Wanting a lot of something, like food or books.', 'She is a voracious reader.', 'Teenagers have voracious appetites.'),
];

/** Gen Z words and phrases, kept clean, with what they mean in plain English. */
export const GENZ_WORDS: readonly DailyWord[] = [
  w('rizz', 'Charm; the ability to win people over.', 'He talked to the whole table and made friends in minutes. Unreal rizz.', 'You need some rizz to pitch to investors.'),
  w('no cap', 'No lie; for real.', 'This biryani is the best in the city, no cap.', 'No cap, I finished the whole book in one night.'),
  w('cap', 'A lie, or not true.', 'You ran 10 km before breakfast? That’s cap.', 'Stop the cap, you never said that.'),
  w('lowkey', 'Quietly, a little, or secretly.', 'I lowkey want to stay home tonight.', 'This song is lowkey amazing.'),
  w('highkey', 'Openly and very much.', 'I highkey love this new café.', 'She’s highkey stressed about the exam.'),
  w('slay', 'To do something extremely well.', 'You slayed that presentation!', 'Her outfit is a total slay.'),
  w('it’s giving', 'It has the feel or vibe of something.', 'This room with fairy lights? It’s giving cosy.', 'Matching hoodies? It’s giving team spirit.'),
  w('delulu', 'Playfully unrealistic; hoping for something unlikely.', 'I think I’ll get the job without applying. I know, I’m delulu.', 'Being a little delulu keeps me motivated.'),
  w('mid', 'Average; not as good as people say.', 'The movie was mid, honestly.', 'Their new burger is kind of mid.'),
  w('ate', 'Did something brilliantly.', 'She ate that dance performance.', 'The designer ate with this collection.'),
  w('ate and left no crumbs', 'Did something perfectly, with nothing to improve.', 'Your speech? Ate and left no crumbs.', 'The chef ate and left no crumbs with that dessert.'),
  w('bussin', 'Really tasty or really good.', 'Mom’s dosa is bussin.', 'This street food is bussin.'),
  w('situationship', 'A close romantic connection that is not an official relationship.', 'They’ve been in a situationship for months.', 'She’s tired of situationships and wants something clear.'),
  w('bet', 'Okay; sure; deal.', '“See you at six?” “Bet.”', 'Bet, I’ll bring the snacks.'),
  w('vibe check', 'A quick check of someone’s mood or energy.', 'Vibe check: how’s everyone feeling today?', 'The new hire passed the vibe check.'),
  w('main character energy', 'Acting confident, like the star of your own story.', 'Walking into the interview with main character energy.', 'Solo trip with headphones on: main character energy.'),
  w('understood the assignment', 'Did exactly what was needed, and did it well.', 'The decorations for the party? They understood the assignment.', 'Her report was clear and short. She understood the assignment.'),
  w('rent free', 'Stuck in your head; you keep thinking about it.', 'That song has been living in my head rent free.', 'His joke is living rent free in my mind.'),
  w('sus', 'Suspicious; something seems off.', 'That email asking for my password is sus.', 'Why is he so quiet? Kind of sus.'),
  w('bestie', 'Best friend; also a friendly way to address anyone.', 'Me and my bestie are going to the concert.', 'Okay bestie, let’s get this done.'),
  w('slaps', 'Is really good, usually about music or food.', 'This playlist slaps.', 'That new song slaps on a long drive.'),
  w('extra', 'Over the top; more than needed.', 'Three cakes for one birthday? That’s so extra.', 'He’s being extra about a tiny mistake.'),
  w('salty', 'Bitter or annoyed, usually about a small thing.', 'He’s still salty about losing the game.', 'Don’t be salty, you’ll win next time.'),
  w('shook', 'Shocked or surprised.', 'I was shook when I saw my exam result.', 'The ending left everyone shook.'),
  w('spill the tea', 'Share the news or gossip.', 'Spill the tea, what happened at the party?', 'She spilled the tea about the new manager.'),
  w('periodt', 'End of discussion; that’s final.', 'Sleep is important, periodt.', 'She’s the best player on the team, periodt.'),
  w('GOAT', 'Greatest of all time.', 'He’s the GOAT of cricket.', 'This recipe is the GOAT.'),
  w('FOMO', 'Fear of missing out.', 'I have FOMO seeing everyone at the fest.', 'Turn off your phone; FOMO isn’t worth it.'),
  w('ghosting', 'Suddenly stopping all replies without explaining.', 'The recruiter ghosted me after two rounds.', 'Ghosting a friend isn’t cool; just tell them.'),
  w('flex', 'To show off.', 'Not to flex, but I woke up at 5 today.', 'His new watch is a big flex.'),
  w('glow up', 'A big improvement in looks, confidence or life.', 'She had a serious glow up after college.', 'My room got a glow up with new lights.'),
  w('vibe', 'A feeling or atmosphere; or to get along well.', 'This café has a calm vibe.', 'We just vibe, no need to talk much.'),
  w('stan', 'To be a huge, loyal fan of someone.', 'I stan this author; I’ve read all her books.', 'We stan a hard-working queen.'),
  w('touch grass', 'Go outside and take a break from the internet.', 'You’ve been online for ten hours, go touch grass.', 'I touched grass today and feel brand new.'),
  w('take the W', 'Accept the win.', 'You got a free coffee? Take the W.', 'We didn’t play well, but we’ll take the W.'),
  w('that’s an L', 'That’s a loss or a fail.', 'Missed the bus by one minute. That’s an L.', 'Forgot to save the file? Big L.'),
  w('based', 'Confidently yourself, even if others disagree.', 'She ordered pineapple pizza without shame. Based.', 'Choosing sleep over the party is based.'),
  w('caught in 4K', 'Caught clearly in the act, with proof.', 'You said you were studying but you’re in the photo at the mall. Caught in 4K.', 'He was caught in 4K eating my fries.'),
  w('hits different', 'Feels special or better in a certain moment.', 'Chai on a rainy evening hits different.', 'Music at 2 a.m. hits different.'),
  w('big yikes', 'Very awkward or embarrassing.', 'He replied-all with a private joke. Big yikes.', 'Big yikes, I called my teacher “Mom”.'),
  w('NPC', 'Someone acting like a background character, with no ideas of their own.', 'Stop scrolling like an NPC and make something.', 'He just repeats what others say, total NPC.'),
  w('era', 'A phase of your life.', 'I’m in my gym era.', 'She’s entering her reading era.'),
  w('the ick', 'A sudden feeling of being put off by someone.', 'He chewed with his mouth open and I got the ick.', 'Bad grammar in texts gives her the ick.'),
  w('red flag', 'A warning sign that something is wrong.', 'Never saying sorry is a red flag.', 'A job with no clear salary? Red flag.'),
  w('green flag', 'A good sign about someone or something.', 'He remembers your friends’ names, green flag.', 'Clear feedback from a manager is a green flag.'),
  w('beige flag', 'A quirky habit that is neither good nor bad.', 'Beige flag: he names all his plants.', 'She claps when the plane lands. Beige flag.'),
  w('iykyk', 'If you know, you know: an inside joke.', 'That canteen samosa at 4 p.m., iykyk.', 'The last bench gang, iykyk.'),
  w('lit', 'Exciting and full of energy.', 'The college fest was lit.', 'This party is lit!'),
  w('fire', 'Amazing; excellent.', 'Your new design is fire.', 'That track is fire.'),
  w('drip', 'A stylish outfit or look.', 'Check out his drip for the wedding.', 'Her drip is always on point.'),
  w('fit', 'Outfit.', 'Rate my fit for today.', 'That fit is clean.'),
  w('bougie', 'Fancy or a little luxurious.', 'Getting coffee in a glass cup feels bougie.', 'We had a bougie brunch for her birthday.'),
  w('savage', 'Boldly honest or brutally cool.', 'Her comeback was savage.', 'He told the boss the truth. Savage.'),
  w('snatched', 'Looking really good and put together.', 'Your hair is snatched today.', 'She looked snatched in that suit.'),
  w('fr', 'For real.', 'I need a holiday, fr.', 'That was the best match, fr fr.'),
  w('ngl', 'Not gonna lie: an honest opinion is coming.', 'Ngl, I liked the old logo more.', 'Ngl, this exam was easier than I thought.'),
  w('tbh', 'To be honest.', 'Tbh, I didn’t read the book.', 'I’m tired tbh.'),
  w('sheesh', 'Said when something is impressive.', 'Sheesh, that’s a big promotion!', 'Sheesh, look at that view.'),
  w('yeet', 'To throw something hard; also a shout of excitement.', 'He yeeted the paper ball into the bin.', 'Final exam done, yeet!'),
  w('pressed', 'Upset or bothered.', 'Why are you so pressed about the seat?', 'She’s not pressed about the result.'),
  w('send it', 'Go for it, fully.', 'Should I apply for that job? Send it.', 'Big hill on the bike? Send it.'),
  w('it’s the ___ for me', 'Points out the thing that stands out most.', 'It’s the confidence for me.', 'It’s the matching socks for me.'),
  w('-core', 'An aesthetic or style, added to the end of a word.', 'My room is very cottagecore.', 'Rainy days and books are cosycore.'),
  w('aesthetic', 'A particular style or a pleasing look.', 'Her notes are so aesthetic.', 'The café has a minimal aesthetic.'),
  w('aura', 'Someone’s cool factor or presence.', 'He stayed calm when everyone panicked. Big aura.', 'Tripping on stage cost me aura points.'),
  w('cooked', 'In trouble, or out of time.', 'Exam tomorrow and I haven’t started. I’m cooked.', 'If the boss sees this bug, we’re cooked.'),
  w('let him cook', 'Let someone continue; they are doing something good.', 'He’s trying a weird idea, but let him cook.', 'She rewrote the whole plan. Let her cook.'),
  w('gatekeep', 'To keep something good to yourself.', 'Don’t gatekeep, where did you get that bag?', 'I gatekeep my favourite café so it never gets crowded.'),
  w('sending me', 'Making me laugh a lot.', 'This meme is sending me.', 'Your voice note is sending me.'),
  w('I’m dead', 'That is extremely funny.', 'The cat fell off the sofa, I’m dead.', 'I’m dead, look at his face in that photo.'),
  w('slept on', 'Underrated; not noticed enough.', 'This band is so slept on.', 'That restaurant is slept on.'),
  w('mood', 'Very relatable.', 'Wanting to nap all day? Mood.', 'That cat lying in the sun is a mood.'),
  w('doomscrolling', 'Endlessly scrolling bad news or feeds.', 'I spent an hour doomscrolling before bed.', 'Stop doomscrolling and get some sleep.'),
  w('Roman Empire', 'Something you think about all the time.', 'That awkward moment from school is my Roman Empire.', 'Her Roman Empire is the ending of that series.'),
  w('soft launch', 'Hinting at something new before fully announcing it.', 'He soft launched his new job with a photo of an ID card.', 'Our app had a soft launch for friends first.'),
  w('say less', 'I understand, no need to explain more.', '“Want to get food?” “Say less.”', 'Say less, I’m on my way.'),
  w('valid', 'Reasonable or acceptable.', 'Feeling tired after that week is valid.', 'Your point is valid.'),
  w('receipts', 'Proof, like screenshots.', 'You said you’d pay. I have receipts.', 'Show me the receipts.'),
  w('clapback', 'A quick, sharp reply to criticism.', 'Her clapback to the troll went viral.', 'That was a classy clapback.'),
  w('ship', 'To want two people to be a couple.', 'I totally ship those two characters.', 'Everyone ships them in the group chat.'),
  w('basic', 'Mainstream and unoriginal.', 'Pumpkin spice everything is a bit basic.', 'Call me basic, but I love that song.'),
  w('glazing', 'Praising someone way too much.', 'Stop glazing the coach, he made one good call.', 'He’s glazing his favourite player again.'),
  w('chat', 'Talking to everyone watching, as if on a stream.', 'Chat, is this a good idea?', 'Chat, I burned the rice again.'),
  w('core memory', 'A memory that shaped who you are.', 'That first trip with friends is a core memory.', 'Winning the quiz was a core memory unlocked.'),
  w('brain rot', 'Low-effort content that drains your focus.', 'Too many short videos give me brain rot.', 'Read a book, cure the brain rot.'),
  w('side quest', 'A small, unplanned adventure.', 'Getting lost on the way turned into a fun side quest.', 'I went for milk and came back with a plant. Side quest.'),
  w('bop', 'A catchy song.', 'This new single is a bop.', 'Put on a bop for the drive.'),
  w('oop', 'A small “oops” when something surprising happens.', 'Oop, I sent that to the wrong chat.', 'Oop, the cake fell.'),
  w('no thoughts, head empty', 'Feeling blank and relaxed, thinking about nothing.', 'Sunday afternoon: no thoughts, head empty.', 'After the exam I was no thoughts, head empty.'),
  w('hype', 'Excitement, or to get someone excited.', 'The hype for the new phone is wild.', 'Hype me up before my interview!'),
  w('bare minimum', 'The smallest effort possible, often said when it’s not enough.', 'Replying to messages is the bare minimum.', 'He did the bare minimum on the group project.'),
  w('W rizz', 'Great charm that worked.', 'He got her number with one joke. W rizz.', 'Complimenting the chef got us free dessert. W rizz.'),
];

const DAY_MS = 86_400_000;

/** Whole days since 1970-01-01 for a YYYY-MM-DD date, the same in every time zone. */
export function dayNumber(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
}

/** A small seeded random number generator (mulberry32), so a shuffle is the same on every device. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The order of the list for one full round. Each round is a fresh shuffle. */
function round(size: number, cycle: number, salt: number): number[] {
  const order = Array.from({ length: size }, (_, i) => i);
  const rand = seeded(cycle * 7919 + salt);
  for (let i = size - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/**
 * The word for a day: the list is shuffled once per round, and each day takes the next one, so nothing repeats
 * until every word has had its day. A new round never starts with the word that ended the last one.
 */
export function pickIndex(size: number, day: number, salt = 0): number {
  const cycle = Math.floor(day / size);
  const pos = day - cycle * size;
  const order = round(size, cycle, salt);
  if (size > 1) {
    const last = round(size, cycle - 1, salt)[size - 1];
    if (order[0] === last) [order[0], order[1]] = [order[1], order[0]];
  }
  return order[pos];
}

export interface DailyPair {
  date: string;
  everyday: DailyWord;
  genz: DailyWord;
}

/** Both words for a date (YYYY-MM-DD). */
export function wordsFor(date: string): DailyPair {
  const day = dayNumber(date);
  return { date, everyday: EVERYDAY_WORDS[pickIndex(EVERYDAY_WORDS.length, day, 1)], genz: GENZ_WORDS[pickIndex(GENZ_WORDS.length, day, 2)] };
}
