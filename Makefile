.PHONY: install lint test build run clean

install:
	npm ci

lint:
	npm run lint

test:
	npm test

build:
	docker build -t gitops-platform-app:local .

run:
	docker run --rm -p 3000:3000 gitops-platform-app:local

clean:
	rm -rf node_modules coverage
