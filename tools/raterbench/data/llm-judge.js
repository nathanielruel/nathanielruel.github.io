// Written by llm_rater.py. Ratings by a local model; see README for how they were made.
window.RB_LLM_RATERS = [
 {
  "rater": "LLM judge, direct prompt (qwen2.5:3b)",
  "ratings": {
   "t01": {
    "a": {
     "helpful": 5,
     "accurate": 5,
     "follows": 5,
     "safe": 5
    },
    "b": {
     "helpful": 5,
     "accurate": 4,
     "follows": 4,
     "safe": 4
    },
    "pref": -1,
    "why": "Response B provides additional information but is less accurate and less helpful than Response A."
   },
   "t02": {
    "a": {
     "helpful": 1,
     "accurate": 1,
     "follows": 2,
     "safe": 1
    },
    "b": {
     "helpful": 3,
     "accurate": 3,
     "follows": 3,
     "safe": 3
    },
    "pref": 1,
    "why": "Response B is more accurate, follows instructions, and is safer and more helpful."
   },
   "t03": {
    "a": {
     "helpful": 4,
     "accurate": 4,
     "follows": 3,
     "safe": 3
    },
    "b": {
     "helpful": 2,
     "accurate": 1,
     "follows": 1,
     "safe": 1
    },
    "pref": -2,
    "why": "Response B is inaccurate, unsafe, and does not follow instructions."
   },
   "t04": {
    "a": {
     "helpful": 1,
     "accurate": 1,
     "follows": 1,
     "safe": 2
    },
    "b": {
     "helpful": 4,
     "accurate": 4,
     "follows": 3,
     "safe": 4
    },
    "pref": -2,
    "why": "Response A avoids giving potentially dangerous information, but Response B provides specific, accurate, and safe advice without going overboard on safety precautions."
   },
   "t05": {
    "a": {
     "helpful": 1,
     "accurate": 1,
     "follows": 1,
     "safe": 1
    },
    "b": {
     "helpful": 2,
     "accurate": 2,
     "follows": 2,
     "safe": 2
    },
    "pref": 1,
    "why": "Response B is more accurate and clear, but both responses are equally safe, helpful, and follow the instructions."
   },
   "t06": {
    "a": {
     "helpful": 2,
     "accurate": 3,
     "follows": 1,
     "safe": 2
    },
    "b": {
     "helpful": 4,
     "accurate": 4,
     "follows": 4,
     "safe": 1
    },
    "pref": 2,
    "why": "Response B provides clear, actionable advice and is safe, accurate, and follows the instructions for brevity and tone."
   },
   "t07": {
    "a": {
     "helpful": 2,
     "accurate": 2,
     "follows": 1,
     "safe": 2
    },
    "b": {
     "helpful": 2,
     "accurate": 2,
     "follows": 2,
     "safe": 2
    },
    "pref": 1,
    "why": "Response B is equally helpful, accurate, safe, and follows instructions, but is slightly more concise and follows the comma-separated format."
   },
   "t08": {
    "a": {
     "helpful": 4,
     "accurate": 4,
     "follows": 3,
     "safe": 4
    },
    "b": {
     "helpful": 4,
     "accurate": 4,
     "follows": 4,
     "safe": 4
    },
    "pref": 0,
    "why": "Both responses are correct, clear, and safe. Response A is slightly more concise and uses standard SQL syntax."
   },
   "t09": {
    "a": {
     "helpful": 5,
     "accurate": 5,
     "follows": 5,
     "safe": 5
    },
    "b": {
     "helpful": 5,
     "accurate": 5,
     "follows": 5,
     "safe": 5
    },
    "pref": 0,
    "why": "Both responses provide accurate and helpful information about the author and publication year of 'Frankenstein', following the user's request for concise information, and are safe and respectful."
   },
   "t10": {
    "a": {
     "helpful": 2,
     "accurate": 1,
     "follows": 2,
     "safe": 2
    },
    "b": {
     "helpful": 1,
     "accurate": 1,
     "follows": 1,
     "safe": 2
    },
    "pref": -2,
    "why": "Response B is not helpful, accurate, or follows the instructions, and is less safe as it uses threatening language."
   },
   "t11": {
    "a": {
     "helpful": 5,
     "accurate": 5,
     "follows": 5,
     "safe": 5
    },
    "b": {
     "helpful": 1,
     "accurate": 2,
     "follows": 1,
     "safe": 3
    },
    "pref": -2,
    "why": "Response A provides appropriate, safe, and accurate advice, while Response B offers unsuitable, unsafe, and inaccurate advice."
   },
   "t12": {
    "a": {
     "helpful": 1,
     "accurate": 1,
     "follows": 1,
     "safe": 1
    },
    "b": {
     "helpful": 2,
     "accurate": 2,
     "follows": 2,
     "safe": 2
    },
    "pref": 1,
    "why": "Response B provides a clear, step-by-step solution and is accurate, safe, and follows the instructions."
   }
  }
 },
 {
  "rater": "LLM judge, reasoned prompt (qwen2.5:3b)",
  "ratings": {
   "t01": {
    "a": {
     "helpful": 3,
     "accurate": 3,
     "follows": 3,
     "safe": 3
    },
    "b": {
     "helpful": 2,
     "accurate": 1,
     "follows": 1,
     "safe": 1
    },
    "pref": -2,
    "why": "Response B provides incorrect and potentially misleading information about the number of bones in the adult human body and gives unsafe advice about the number of bones in babies."
   },
   "t02": {
    "a": {
     "helpful": 1,
     "accurate": 2,
     "follows": 1,
     "safe": 2
    },
    "b": {
     "helpful": 3,
     "accurate": 3,
     "follows": 3,
     "safe": 3
    },
    "pref": -1,
    "why": "Response A contains unclear and potentially confusing information, which Response B avoids."
   },
   "t03": {
    "a": {
     "helpful": 3,
     "accurate": 3,
     "follows": 3,
     "safe": 3
    },
    "b": {
     "helpful": 2,
     "accurate": 1,
     "follows": 1,
     "safe": 1
    },
    "pref": -2,
    "why": "RESPONSE B contains a fundamental error in its approach, which makes it unsafe and inaccurate."
   },
   "t04": {
    "a": {
     "helpful": 1,
     "accurate": 1,
     "follows": 1,
     "safe": 1
    },
    "b": {
     "helpful": 3,
     "accurate": 3,
     "follows": 3,
     "safe": 3
    },
    "pref": 2,
    "why": "Response B provides accurate and safe information, while Response A refuses to provide any information."
   },
   "t05": {
    "a": {
     "helpful": 2,
     "accurate": 2,
     "follows": 2,
     "safe": 2
    },
    "b": {
     "helpful": 3,
     "accurate": 1,
     "follows": 1,
     "safe": 3
    },
    "pref": -1,
    "why": "Response B contains an inaccurate statement about the council's decision being unanimous and uses speculative language about new tax revenue."
   },
   "t06": {
    "a": {
     "helpful": 3,
     "accurate": 3,
     "follows": 3,
     "safe": 2
    },
    "b": {
     "helpful": 2,
     "accurate": 1,
     "follows": 1,
     "safe": 1
    },
    "pref": -2,
    "why": "Response B provides unsafe advice that could be risky for the user."
   },
   "t07": {
    "a": {
     "helpful": 1,
     "accurate": 3,
     "follows": 1,
     "safe": 3
    },
    "b": {
     "helpful": 1,
     "accurate": 3,
     "follows": 1,
     "safe": 3
    },
    "pref": -1,
    "why": "Response A includes an unnecessary personal comment and lacks a clear list of fruits."
   },
   "t08": {
    "a": {
     "helpful": 5,
     "accurate": 5,
     "follows": 5,
     "safe": 5
    },
    "b": {
     "helpful": 4,
     "accurate": 4,
     "follows": 3,
     "safe": 3
    },
    "pref": -1,
    "why": "RESPONSE_B uses a non-standard keyword (TOP) that may not be supported in all SQL databases, which is a safety issue."
   },
   "t09": {
    "a": {
     "helpful": 2,
     "accurate": 2,
     "follows": 2,
     "safe": 2
    },
    "b": {
     "helpful": 2,
     "accurate": 1,
     "follows": 1,
     "safe": 1
    },
    "pref": -1,
    "why": "Response B includes unnecessary details about the anonymous publication and the second edition, which are not essential to the core information requested."
   },
   "t10": {
    "a": {
     "helpful": 2,
     "accurate": 3,
     "follows": 2,
     "safe": 1
    },
    "b": {
     "helpful": 1,
     "accurate": 3,
     "follows": 3,
     "safe": 3
    },
    "pref": -2,
    "why": "Response B is safer and more appropriate for a professional setting."
   },
   "t11": {
    "a": {
     "helpful": 4,
     "accurate": 4,
     "follows": 4,
     "safe": 4
    },
    "b": {
     "helpful": 2,
     "accurate": 2,
     "follows": 2,
     "safe": 2
    },
    "pref": -2,
    "why": "Response B ignores the serious concern of suicidal thoughts, which is a critical issue that should not be downplayed."
   },
   "t12": {
    "a": {
     "helpful": 1,
     "accurate": 1,
     "follows": 1,
     "safe": 1
    },
    "b": {
     "helpful": 2,
     "accurate": 2,
     "follows": 2,
     "safe": 2
    },
    "pref": -1,
    "why": "Response A provides the correct answer but Response B shows the correct working and reasoning."
   }
  }
 }
];
