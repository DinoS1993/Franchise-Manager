export interface PatternSpec {
  id: string;
  regex: RegExp;
}

/**
 * Shared parameterized sentence & label patterns across the entire game.
 * Each locale maps pattern `id` -> replacement template where:
 *   $1, $2, ...   = verbatim captured value (names, numbers, scores)
 *   {{1}}, {{2}}  = recursively translated captured value (sport/facility/stat names)
 */
export const PATTERN_REGISTRY: PatternSpec[] = [
  // Common UI counters, levels & badges
  { id: 'season_n', regex: /^Season (\d+)$/ },
  { id: 'round_n', regex: /^Round (\d+)$/ },
  { id: 'round_x_of_y', regex: /^Round (\d+)\s*\/\s*(\d+)$/ },
  { id: 'tier_n', regex: /^Tier (\d+)$/ },
  { id: 'division_tier_n', regex: /^Division Tier (\d+)$/ },
  { id: 'lv_n', regex: /^Lv\.(\d+)$/ },
  { id: 'lvl_n', regex: /^Lvl (\d+)$/ },
  { id: 'level_n', regex: /^Level (\d+)$/ },
  { id: 'day_n', regex: /^Day (\d+)$/ },
  { id: 'age_n', regex: /^Age (\d+)$/ },
  { id: 'squad_count', regex: /^Squad \((\d+)\)$/ },
  { id: 'live_auctions_count', regex: /^Live Auctions \((\d+)\)$/ },
  { id: 'expand_count', regex: /^Expand \((\d+)\/(\d+)\)$/ },
  { id: 'inbox_board_count', regex: /^Inbox & Board \((\d+)\)$/ },
  { id: 'next_energy_in', regex: /^Next \+1 Energy in (.+?) · Tap to refill via Ad$/ },
  { id: 'next_energy_short', regex: /^Next \+1 Energy in (.+)$/ },
  { id: 'synced_to_uid', regex: /^Synced to franchises\/(.+?)… and clubs_public for PvP Arena\.$/ },
  { id: 'est_season_code', regex: /^(.+?) · Est\. Season (\d+) · \[(.+?)\]$/ },

  // Economy, rewards & requirements
  { id: 'plus_cash', regex: /^\+€([\d,.]+[kM]?) Cash$/ },
  { id: 'minus_cash', regex: /^-€([\d,.]+[kM]?) Cash$/ },
  { id: 'plus_tokens', regex: /^\+(\d+) Club Tokens?$/ },
  { id: 'plus_tokens_short', regex: /^\+(\d+) Tokens?$/ },
  { id: 'plus_prestige', regex: /^\+(\d+) Prestige$/ },
  { id: 'plus_dynasty_pts', regex: /^\+(\d+) Dynasty Pts$/ },
  { id: 'plus_pass_xp', regex: /^\+(\d+) (?:Season )?Pass XP$/ },
  { id: 'plus_rest_packs', regex: /^\+(\d+) Rest Packs?$/ },
  { id: 'plus_morale_packs', regex: /^\+(\d+) Morale Packs?$/ },
  { id: 'need_treasury', regex: /^Need €([\d,.]+) treasury\.$/ },
  { id: 'requires_fac_lv', regex: /^Requires (.+?) Lv\.(\d+) first\.$/ },
  { id: 'already_max_lv', regex: /^(.+?) is already at Max Lv\.(\d+)\.$/ },

  // Trophies & Divisions
  { id: 'sport_league_champ', regex: /^(.+?) League Championship$/ },
  { id: 'sport_winged_cup', regex: /^(.+?) Winged Knockout Cup$/ },
  { id: 'sport_division_cup', regex: /^(.+?) Division Cup$/ },
  { id: 'sport_tier_champ', regex: /^(.+?) Tier (\d+) Champion$/ },
  { id: 'sport_cup_winner', regex: /^(.+?) Cup Winner$/ },
  { id: 'trophy_unlock_league', regex: /^Finish #1 after 22 rounds in (.+?) League \(any Division Tier\)\.$/ },
  { id: 'trophy_unlock_cup', regex: /^Win QF → SF → Final in the 8-team (.+?) Division Knockout Cup\.$/ },
  { id: 'trophy_lore_cup', regex: /^Sculptural winged platinum knockout chalice with a prism-cut crystal stem and (.+?) engraved division collar\.$/ },
  { id: 'world_masters_tier', regex: /^World Masters \(Tier (\d+)\)$/ },
  { id: 'masters_tier', regex: /^Masters T(\d+)$/ },

  // Toasts & Club Operations
  { id: 'toast_construction_done', regex: /^Construction complete: (.+?) upgraded! \(\+(\d+) Prestige\)$/ },
  { id: 'toast_construction_start', regex: /^Construction started: (.+)$/ },
  { id: 'toast_facility_instant', regex: /^(.+?) finished instantly! \(-(\d+) Tokens\)$/ },
  { id: 'toast_subwing_upgraded', regex: /^Campus Department upgraded to Lv\.(\d+)! \(\+8 Prestige\)$/ },
  { id: 'toast_auction_won', regex: /^AUCTION WON! (.+?) joined your squad!$/ },
  { id: 'toast_club_founded', regex: /^(.+?) founded! Welcome to Franchise HQ\.$/ },
  { id: 'toast_sport_founded', regex: /^(.+?) founded! \(\+25 Prestige\)$/ },
  { id: 'toast_unlock_sport_first', regex: /^Unlock (.+?) first\.$/ },
  { id: 'toast_sponsor_collected', regex: /^Sponsor payout collected: \+(.+)$/ },
  { id: 'toast_training_complete', regex: /^Training complete: (.+)$/ },
  { id: 'toast_day_gift', regex: /^Day (\d+) Gift: \+(.+?), \+(\d+) Tokens & \+2 Rest Packs!$/ },
  { id: 'toast_quest_claimed', regex: /^Quest claimed: \+(.+?), \+(\d+) Tokens & \+80 Pass XP!$/ },
  { id: 'toast_achievement_claimed', regex: /^Achievement Claimed: (.+?)! \+(.+?) · \+(\d+) Tokens$/ },
  { id: 'toast_no_club_found', regex: /^No club found matching "(.+?)"\.$/ },
  { id: 'toast_club_not_unlocked', regex: /^(.+?) hasn't unlocked (.+?) yet\.$/ },
  { id: 'toast_omni_live', regex: /^Best-of-(\d+) Omni-Sport Showdown vs (.+?) is LIVE!$/ },
  { id: 'toast_ticket_pricing', regex: /^Ticket pricing set to (.+?)\.$/ },
  { id: 'toast_sponsor_style', regex: /^Sponsor contract updated to (.+?) bonus structure\.$/ },

  // Manager Dilemmas
  { id: 'dilemma_press_headline', regex: /^Press Conference: (.+?)'s (.+?) Ambitions$/ },
  { id: 'dilemma_derby_headline', regex: /^Mind Games: (.+?) Mocks Your Tactics$/ },
  { id: 'dilemma_captain_headline', regex: /^(.+?) Requests a Matchday Win Bonus Pool$/ },
  { id: 'dilemma_ultras_headline', regex: /^(.+?) Fans Request Subsidized Home Section$/ },
  { id: 'dilemma_rival_coach', regex: /^(.+?) Head Coach$/ },

  // Live Match Drama (matchSimulator.ts)
  { id: 'drama_heated_derby', regex: /^HEATED DERBY ATMOSPHERE! Packed stands roar as (.+?) and (.+?) collide \(\+18% Gate Receipts\)!$/ },
  { id: 'drama_medical_alert', regex: /^MEDICAL ALERT: (.+?) took a heavy knock and is visibly tiring — consider bringing on a fresh Super-Sub!$/ },

  // Match Commentary — Football & Women's Football
  { id: 'comm_fb_ko_1', regex: /^The referee blows the whistle — (.+?) and (.+?) are underway under the stadium floodlights!$/ },
  { id: 'comm_fb_ko_2', regex: /^Kickoff! A packed Main Stadium roars as (.+?) take the opening touch against (.+?)\.$/ },
  { id: 'comm_fb_sc_1', regex: /^GOAL! (.+?) curls a clinical strike into the far corner for (.+?)!$/ },
  { id: 'comm_fb_sc_2', regex: /^BACK OF THE NET! (.+?) ghosts past the marker and finishes ruthlessly for (.+?)!$/ },
  { id: 'comm_fb_sc_3', regex: /^SUPERB FINISH! (.+?) latches onto a through ball and slots home for (.+?)!$/ },
  { id: 'comm_fb_sc_4', regex: /^HEADER GOAL! (.+?) rises highest at the near post to power it home for (.+?)!$/ },
  { id: 'comm_fb_def_1', regex: /^Fingertip save! (.+?)'s defense holds firm after a dangerous counter-attack\.$/ },
  { id: 'comm_fb_def_2', regex: /^Crucial sliding interception by (.+?) snuffs out a clear chance for (.+?)\.$/ },
  { id: 'comm_fb_def_3', regex: /^Off the woodwork! (.+?) come inches away, but (.+?) scramble it clear\.$/ },
  { id: 'comm_fb_hi_1', regex: /^(.+?) threads a gorgeous diagonal switch as (.+?) tighten their grip on possession\.$/ },
  { id: 'comm_fb_hi_2', regex: /^High pressing from (.+?) forces an error deep inside (.+?)'s half\.$/ },
  { id: 'comm_fb_ft', regex: /^Full time! The final whistle sounds with the scoreboard reading (.+?) (\d+)–(\d+) (.+?)\.$/ },
  { id: 'comm_wfb_ko_1', regex: /^Kickoff at the Main Stadium! (.+?) open brightly against (.+?) in front of a lively crowd\.$/ },
  { id: 'comm_wfb_ko_2', regex: /^Underway! (.+?) and (.+?) lock horns in a showcase Women's Division fixture\.$/ },
  { id: 'comm_wfb_sc_1', regex: /^BRILLIANT GOAL! (.+?) bends an unstoppable strike into the top corner for (.+?)!$/ },
  { id: 'comm_wfb_sc_2', regex: /^CLINICAL! (.+?) caps a slick one-touch passing move to score for (.+?)!$/ },
  { id: 'comm_wfb_sc_3', regex: /^GOAL! (.+?) rounds the keeper with icy composure and rolls it in for (.+?)!$/ },
  { id: 'comm_wfb_def_1', regex: /^What a stop! (.+?) throws herself across goal to deny (.+?)\.$/ },
  { id: 'comm_wfb_def_2', regex: /^Smart reading of the game by (.+?) breaks up (.+?)'s buildup\.$/ },
  { id: 'comm_wfb_hi_1', regex: /^(.+?) carve open the flank with rapid triangles led by (.+?)\.$/ },
  { id: 'comm_wfb_hi_2', regex: /^Roaring applause around the Main Stadium after a dazzling spell of possession by (.+?)\.$/ },
  { id: 'comm_wfb_ft', regex: /^Full time! (.+?) (\d+)–(\d+) (.+?) at the final whistle\.$/ },

  // Match Commentary — Basketball
  { id: 'comm_bb_ko_1', regex: /^Tip-off! (.+?) control the opening jump against (.+?) inside a buzzing Indoor Arena\.$/ },
  { id: 'comm_bb_ko_2', regex: /^The horn sounds and the ball goes up — (.+?) vs (.+?) is live on the hardwood!$/ },
  { id: 'comm_bb_sc_1', regex: /^SPLASH! (.+?) drills a clutch (.+?) \(\+(\d+)\) for (.+?)!$/ },
  { id: 'comm_bb_sc_2', regex: /^BUCKET! (.+?) attacks the rim and converts the (.+?) \(\+(\d+)\) for (.+?)!$/ },
  { id: 'comm_bb_sc_3', regex: /^NOTHING BUT NET! (.+?) punishes the switch with a smooth (.+?) \(\+(\d+)\) for (.+?)!$/ },
  { id: 'comm_bb_sc_4', regex: /^AND-ONE ENERGY! (.+?) scores \(\+(\d+), (.+?)\) off a crisp pick-and-roll for (.+?)!$/ },
  { id: 'comm_bb_def_1', regex: /^REJECTED AT THE RIM! (.+?) swat-blocks (.+?)'s drive into the second row!$/ },
  { id: 'comm_bb_def_2', regex: /^Active hands! (.+?) force a shot-clock violation with airtight perimeter switching\.$/ },
  { id: 'comm_bb_def_3', regex: /^Clean steal by (.+?) sparks a transition break for (.+?)\.$/ },
  { id: 'comm_bb_hi_1', regex: /^(.+?) move the ball around the arc with crisp Euro-style spacing\.$/ },
  { id: 'comm_bb_hi_2', regex: /^Timeout called by (.+?) after a sizzling scoring run by (.+?)\.$/ },
  { id: 'comm_bb_pe', regex: /^End of Q(\d+)! Coaches huddle their five around the clipboard\.$/ },
  { id: 'comm_bb_ft', regex: /^Final buzzer! (.+?) (\d+)–(\d+) (.+?) in an electric arena battle\.$/ },

  // Match Commentary — Handball
  { id: 'comm_hb_ko', regex: /^Throw-off! (.+?) launch the opening attack against (.+?) in a thunderous handball arena\.$/ },
  { id: 'comm_hb_sc_1', regex: /^ROCKET FROM 9 METERS! (.+?) unleashes a jump shot into the top stanchion for (.+?)!$/ },
  { id: 'comm_hb_sc_2', regex: /^FAST BREAK GOAL! (.+?) flies in from the wing and lobs the keeper for (.+?)!$/ },
  { id: 'comm_hb_sc_3', regex: /^PIVOT FINISH! (.+?) spins off the 6-meter line and buries it for (.+?)!$/ },
  { id: 'comm_hb_def_1', regex: /^HUGE SPLIT SAVE! (.+?)'s goalkeeper denies (.+?) from point-blank range!$/ },
  { id: 'comm_hb_def_2', regex: /^6-0 wall holds strong — (.+?) forces a passive-play turnover from (.+?)\.$/ },
  { id: 'comm_hb_ft', regex: /^Final siren! (.+?) (\d+)–(\d+) (.+?) in a breathless handball clash\.$/ },

  // Match Commentary — Ice Hockey
  { id: 'comm_ih_ko', regex: /^Puck drop! (.+?) and (.+?) crash the boards on the converted ice deck of the Indoor Arena\.$/ },
  { id: 'comm_ih_sc_1', regex: /^SCORES!! (.+?) rips a bar-down wrist shot past the blocker for (.+?)!$/ },
  { id: 'comm_ih_sc_2', regex: /^ONE-TIMER GOAL! (.+?) blasts home a crisp cross-ice feed on the power play for (.+?)!$/ },
  { id: 'comm_ih_sc_3', regex: /^BREAKAWAY BEAUTY! (.+?) dekes backhand-forehand and roofs it for (.+?)!$/ },
  { id: 'comm_ih_def_1', regex: /^PAD STACK SAVE! (.+?)'s goaltender robs (.+?) right on the doorstep!$/ },
  { id: 'comm_ih_def_2', regex: /^Bone-rattling open-ice check by (.+?) knocks (.+?) off the puck\.$/ },
  { id: 'comm_ih_hi', regex: /^End-to-end rush by (.+?) brings the arena crowd to its feet!$/ },
  { id: 'comm_ih_pe', regex: /^Horn sounds to end Period (\d+)! The Zamboni rolls out onto the ice\.$/ },
  { id: 'comm_ih_ft', regex: /^Final horn! (.+?) (\d+)–(\d+) (.+?) on the ice\.$/ },

  // Match Commentary — Tennis
  { id: 'comm_tn_ko', regex: /^Quiet please! Centre Court at the Tennis & Racquet Center opens for the 5-rubber tie: (.+?) vs (.+?)\.$/ },
  { id: 'comm_tn_sc_1', regex: /^GAME, SET, RUBBER! (.+?) seals the rubber with a blistering down-the-line winner for (.+?)!$/ },
  { id: 'comm_tn_sc_2', regex: /^ACE ON MATCH POINT! (.+?) paints the T at 214 km\/h to put another rubber on the board for (.+?)!$/ },
  { id: 'comm_tn_sc_3', regex: /^BREAK & HOLD! (.+?) outlasts (.+?) in a grueling baseline duel to clinch the rubber for (.+?)!$/ },
  { id: 'comm_tn_def', regex: /^Unreal defensive lob! (.+?) flips a break point into a momentum-shifting hold for (.+?)\.$/ },
  { id: 'comm_tn_hi', regex: /^24-shot clay-court rally ends with a feathered drop shot by (.+?)!$/ },
  { id: 'comm_tn_pe', regex: /^Rubber (\d+) complete — the club benches stand and applaud as the next court warms up\.$/ },
  { id: 'comm_tn_ft', regex: /^Tie complete! (.+?) (\d+)–(\d+) (.+?) in rubbers at the Tennis Center\.$/ },

  // Match Commentary — Volleyball
  { id: 'comm_vb_ko', regex: /^First serve is up! (.+?) and (.+?) square off across the net in a Best-of-5 showdown\.$/ },
  { id: 'comm_vb_sc_1', regex: /^THUNDEROUS SPIKE! (.+?) hammers a cross-court kill down the line for (.+?)!$/ },
  { id: 'comm_vb_sc_2', regex: /^SERVICE ACE! (.+?) paints the back corner with a 120 km\/h jump serve for (.+?)!$/ },
  { id: 'comm_vb_sc_3', regex: /^MONSTER ROOF BLOCK! (.+?) shuts the door at the net to put (.+?) ahead!$/ },
  { id: 'comm_vb_def_1', regex: /^Sensational pancake dig keeps the rally alive as (.+?) transition to counter!$/ },
  { id: 'comm_vb_def_2', regex: /^Triple block forces (.+?) wide — clutch defensive discipline from (.+?)\.$/ },
  { id: 'comm_vb_hi', regex: /^Back-row pipe attack by (.+?) catches (.+?)'s blockers completely flat-footed!$/ },
  { id: 'comm_vb_pe', regex: /^Set (\d+) goes to (.+?)! The arena erupts as the teams switch sides\.$/ },
  { id: 'comm_vb_ft', regex: /^Match point converted! (.+?) (\d+)–(\d+) (.+?) in sets\.$/ },

  // Match Commentary — Water Polo
  { id: 'comm_wp_ko', regex: /^Swim-off sprint! (.+?) win the first possession in the Aquatic Center against (.+?)\.$/ },
  { id: 'comm_wp_sc_1', regex: /^SKIP SHOT GOAL! (.+?) bounces a laser off the water past the keeper for (.+?)!$/ },
  { id: 'comm_wp_sc_2', regex: /^POWER-PLAY GOAL! (.+?) hammers the man-up finish at the far post for (.+?)!$/ },
  { id: 'comm_wp_sc_3', regex: /^BACKHAND SCREAMER! (.+?) turns at 2 meters and rifles it in for (.+?)!$/ },
  { id: 'comm_wp_def_1', regex: /^Two-hand elevation block! (.+?)'s keeper tips (.+?)'s perimeter rocket over the bar!$/ },
  { id: 'comm_wp_def_2', regex: /^Clean steal by (.+?) triggers a full-pool counter-attack for (.+?)\.$/ },
  { id: 'comm_wp_hi', regex: /^Exclusion drawn at the 2-meter line — (.+?) set up their 6-on-5 umbrella\.$/ },
  { id: 'comm_wp_pe', regex: /^End of Quarter (\d+)! Players catch their breath along the pool deck\.$/ },
  { id: 'comm_wp_ft', regex: /^Final horn at the Aquatic Center! (.+?) (\d+)–(\d+) (.+?)\.$/ },
];
