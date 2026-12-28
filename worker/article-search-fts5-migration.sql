
-- Compact external-content full-text index; article text remains stored only in articles.
CREATE VIRTUAL TABLE IF NOT EXISTS articles_fts USING fts5(title,kind,body,content='articles',content_rowid='id',tokenize='unicode61',detail=none);
CREATE TRIGGER IF NOT EXISTS articles_fts_ai AFTER INSERT ON articles BEGIN
  INSERT INTO articles_fts(rowid,title,kind,body) VALUES(new.id,new.title,new.kind,new.body);
END;
CREATE TRIGGER IF NOT EXISTS articles_fts_ad AFTER DELETE ON articles BEGIN
  INSERT INTO articles_fts(articles_fts,rowid,title,kind,body) VALUES('delete',old.id,old.title,old.kind,old.body);
END;
CREATE TRIGGER IF NOT EXISTS articles_fts_au AFTER UPDATE ON articles BEGIN
  INSERT INTO articles_fts(articles_fts,rowid,title,kind,body) VALUES('delete',old.id,old.title,old.kind,old.body);
  INSERT INTO articles_fts(rowid,title,kind,body) VALUES(new.id,new.title,new.kind,new.body);
END;
-- Rebuild once so articles published before this migration are searchable.
INSERT INTO articles_fts(articles_fts) VALUES('rebuild');
