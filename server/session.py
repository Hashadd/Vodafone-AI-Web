import threading
import time

from .data import Account


class Session:
    def __init__(self):
        self.account = Account()
        self.lock = threading.Lock()
        self.touched = time.time()
        self.actions = {}
        self.new_chat()

    def new_chat(self):
        """Forget the conversation, keep the account as the customer left it."""
        for a in self.actions.values():
            if a["status"] == "pending":
                a["status"] = "cancelled"
        self.messages = []   # model history, append-only within a chat
        self.events = []     # app events the model hasn't been told about yet
        self.last_intent = None

    def note(self, text):
        self.events.append(text)

    def take_events(self):
        out, self.events = self.events, []
        return out
